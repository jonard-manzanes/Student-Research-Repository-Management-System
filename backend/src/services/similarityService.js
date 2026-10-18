const { Worker } = require('node:worker_threads');
const { setImmediate: yieldTurn } = require('node:timers/promises');
const model = require('../models/similarityModel');
const textModel = require('../models/manuscriptTextModel');
const textService = require('./manuscriptTextService');
const algorithm = require('./similarityAlgorithm');
let running = false, timer, drainPromise;
const numeric = (name, fallback, max) => Math.min(max, Math.max(1, Number(process.env[name]) || fallback));
async function indexed(source) {
  const cached = await textModel.locate(source);
  if (cached) {
    const terms = await textModel.terms(cached.cacheKey, algorithm.VERSION);
    if (terms) return { ...cached, ...terms };
  }
  const extracted = await textService.get(source);
  const features = algorithm.features(extracted.prepared);
  await textModel.saveFeatures(extracted.cacheKey, algorithm.VERSION, features);
  return { cacheKey: extracted.cacheKey, contentHash: extracted.contentHash, terms: features.terms, normalizedHash: features.normalizedHash, wordCount: features.wordCount };
}
function passageWorker(target) {
  const worker = new Worker(require.resolve('./similarityWorker'), { workerData: { target } });
  const waiting = new Map(); let sequence = 0;
  const rejectAll = error => { for (const request of waiting.values()) request.reject(error); waiting.clear(); };
  worker.on('message', message => {
    const request = waiting.get(message.id); if (!request) return;
    waiting.delete(message.id);
    if (message.error) request.reject(new Error(message.error)); else request.resolve(message.result);
  });
  worker.on('error', rejectAll);
  worker.on('exit', () => rejectAll(new Error('Similarity passage worker stopped.')));
  return { compare(source) { return new Promise((resolve, reject) => { const id = ++sequence; waiting.set(id, { resolve, reject }); worker.postMessage({ id, source }); }); }, close: () => worker.terminate() };
}
async function analyze(job) {
  const deadline = Date.now() + numeric('SIMILARITY_JOB_TIMEOUT_SECONDS', 7200, 86400) * 1000;
  const target = await model.version(job.manuscript_version_id);
  if (model.identity(target) !== job.source_identity) throw new Error('The PDF changed before analysis. Request a new analysis.');
  const current = await indexed(target);
  if (!current.wordCount) throw Object.assign(new Error('No reliable selectable research prose was found. Scanned or unreadable PDFs require manual review; OCR is not supported.'), { statusCode: 422 });
  const targetFeatures = await textModel.features(current.cacheKey, algorithm.VERSION);
  const candidates = await model.corpus(target), documents = [], seenHashes = new Set(), seenText = new Set();
  const df = Object.create(null);
  for (const term of Object.keys(current.terms)) df[term] = 1;
  let skippedDocuments = 0, duplicateDocuments = 0;
  for (const candidate of candidates) {
    if (Date.now() > deadline) throw new Error('Similarity job time limit exceeded.');
    if (candidate.documentSha256 && seenHashes.has(candidate.documentSha256)) { duplicateDocuments++; continue; }
    try {
      const indexedDocument = await indexed(candidate);
      candidate.documentSha256 = indexedDocument.contentHash;
      if (!indexedDocument.wordCount) { skippedDocuments++; continue; }
      if (seenHashes.has(indexedDocument.contentHash) || seenText.has(indexedDocument.normalizedHash)) { duplicateDocuments++; continue; }
      seenHashes.add(indexedDocument.contentHash); seenText.add(indexedDocument.normalizedHash);
      for (const term of Object.keys(indexedDocument.terms)) df[term] = (df[term] || 0) + 1;
      documents.push({ candidate, cacheKey: indexedDocument.cacheKey });
    } catch (error) {
      if (error.code && /^(ER_|ECONN|ETIMEDOUT|PROTOCOL_)/.test(error.code)) throw error;
      skippedDocuments++; console.error('Similarity source unavailable:', candidate.versionId, error.code || 'extraction error');
    }
    await yieldTurn();
  }
  for (const document of documents) {
    const terms = await textModel.terms(document.cacheKey, algorithm.VERSION);
    document.score = algorithm.cosine(current.terms, terms.terms, df, documents.length + 1);
    await yieldTurn();
  }
  documents.sort((a, b) => b.score - a.score || a.candidate.manuscriptId - b.candidate.manuscriptId);
  const limit = numeric('SIMILARITY_CANDIDATE_LIMIT', 50, 200);
  const shortlisted = documents.filter(document => document.score > 0).slice(0, limit);
  const sources = [], ranges = []; let matchedPassages = 0;
  const worker = shortlisted.length ? passageWorker(targetFeatures) : null;
  const timeout = worker && setTimeout(() => void worker.close(), Math.max(1, deadline - Date.now()));
  try {
    for (const document of shortlisted) {
      const comparison = await worker.compare(await textModel.features(document.cacheKey, algorithm.VERSION));
      if (!comparison.matchCount) continue;
      matchedPassages += comparison.matchCount; ranges.push(...comparison.ranges);
      const source = document.candidate;
      sources.push({ manuscriptId: source.manuscriptId, versionId: source.versionId, title: source.title, authors: source.authors,
        department: source.department, program: source.program, researchYear: source.researchYear,
        documentSimilarity: Math.round(document.score * 100) / 100, matchCount: comparison.matchCount,
        passages: comparison.matches, passagesTruncated: comparison.passagesTruncated });
    }
  } finally { if (timeout) clearTimeout(timeout); await worker?.close(); }
  return { ...algorithm.coverage(ranges, current.wordCount), contentHash: current.contentHash, versionId: target.versionId,
    corpusRevision: model.revision(candidates), algorithmVersion: algorithm.VERSION,
    comparedManuscripts: documents.length, matchedSources: sources.length, matchedPassages,
    eligibleWords: current.wordCount, passageCandidates: shortlisted.length, candidateLimit: limit,
    candidateLimitReached: documents.filter(document => document.score > 0).length > limit,
    skippedDocuments, duplicateDocuments, sources, analyzedAt: new Date().toISOString() };
}
async function runQueue() {
  if (running) return; running = true;
  let release;
  try {
    release = await model.workerLock(); if (!release) return;
    for (let job; (job = await model.claim());) {
      const beat = setInterval(() => model.heartbeat(job).catch(error => console.error('Similarity heartbeat failed:', error.code)), 30000);
      try {
        const report = await analyze(job);
        const source = await model.version(job.manuscript_version_id);
        if (model.identity(source) !== job.source_identity || source.documentSha256 && source.documentSha256 !== report.contentHash) throw new Error('PDF changed during analysis.');
        await model.complete(job, source, report);
      } catch (error) {
        await model.failed(job, error.statusCode ? error.message : 'Internal similarity analysis could not complete. Retry the report or contact an administrator.');
        console.error('Similarity analysis failed:', job.id, error.code || 'processing error');
      } finally { clearInterval(beat); }
    }
  } catch (error) { console.error('Similarity queue unavailable:', error.code || 'database error'); }
  finally { try { await release?.(); } finally { running = false; } }
}
function drain() {
  if (!drainPromise) drainPromise = runQueue().finally(() => { drainPromise = null; });
  return drainPromise;
}
function startWorker() {
  if (timer) return;
  timer = setInterval(() => void drain(), 5000); timer.unref(); void drain();
}
async function request(source, userId, refresh = false) {
  const rows = await model.corpus(source);
  const result = await model.enqueue(source, model.revision(rows), userId, refresh);
  setImmediate(() => void drain()); return model.present(result);
}
function scheduleUpload(studentId, manuscriptId, version) {
  setImmediate(async () => {
    try {
      const context = await model.source({ id: studentId, role: 'student' }, manuscriptId);
      if (context.source.version === version && context.source.status !== 'draft') await request(context.source, studentId);
    } catch (error) { console.error('Similarity scheduling failed; submission remains saved:', error.code || 'service error'); }
  });
}
async function read(source, person) {
  const saved = model.present(await model.latest(source));
  if (!saved) return { status: 'pending', versionId: source.versionId, needsAnalysis: true };
  const corpus = await model.corpus(source);
  const outdated = saved.corpusRevision !== model.revision(corpus) || saved.algorithmVersion !== algorithm.VERSION;
  const { sources = [], ...summary } = saved;
  if (person.role === 'student') return { ...summary, outdated };
  const visible = sources.filter(result => corpus.some(candidate => candidate.versionId === result.versionId && model.visible(person, candidate)));
  return { ...summary, outdated, sources: visible, restrictedMatches: visible.length < sources.length };
}
module.exports = { request, read, scheduleUpload, startWorker, drain, analyze, indexed };
