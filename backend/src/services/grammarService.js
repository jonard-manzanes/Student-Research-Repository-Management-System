const reports = require('../models/grammarCacheModel');
const pdfCache = require('./pdfCacheService');
const storage = require('./r2Service');
const { preprocessPdf } = require('./grammarPreprocessingService');
const { hashPdf } = require('./pdfDocumentService');
const languageTool = require('./languageToolService');
const { batches, findingsForBatch } = require('./grammarFindingService');
const { failure } = require('./pdfTextService');
const jobs = new Map(), queue = [];
let running = false;
const keyFor = reports.keyFor;
function publicJob(job) {
  if (!job) return { status: 'idle', findings: [] };
  const { source, expires, release, ...result } = job; return result;
}
async function status(source) {
  const local = jobs.get(keyFor(source));
  if (local && ['queued', 'processing'].includes(local.status)) return publicJob(local);
  const saved = await reports.read(source);
  if (saved && ['queued', 'processing'].includes(saved.status)) {
    const release = await reports.lock(source);
    if (release) {
      try {
        const latest = await reports.read(source);
        if (latest && ['queued', 'processing'].includes(latest.status)) {
          const failed = { ...latest, status: 'failed', stage: 'failed', findings: [], message: 'The grammar worker stopped. Retry the grammar check.' };
          await reports.save(source, failed); return failed;
        }
        return latest || publicJob(null);
      } finally { await release(); }
    }
  }
  return saved || publicJob(null);
}
async function download(source, { timeoutMs = 30000 } = {}) {
  const controller = new AbortController(); let body, timer;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort(); body?.destroy?.();
      reject(failure('Downloading the manuscript PDF timed out. Please retry the grammar check.', 503));
    }, timeoutMs);
  });
  const read = async () => {
    const object = await storage.getPdfObject(source.fileUrl, { abortSignal: controller.signal });
    body = object.Body;
    if (controller.signal.aborted) { body?.destroy?.(); throw failure('Downloading the manuscript PDF timed out. Please retry the grammar check.', 503); }
    if (!body) throw failure('The manuscript PDF is unavailable.', 404);
    const chunks = []; let size = 0;
    for await (const chunk of body) {
      size += chunk.length;
      if (size > 50 * 1024 * 1024) { body.destroy?.(); throw failure('The PDF must be 50 MB or smaller.', 400); }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  };
  try { return await Promise.race([read(), timeout]); }
  finally { clearTimeout(timer); }
}
async function run(job) {
  job.status = 'processing'; job.stage = 'downloading';
  try {
    const buffer = await pdfCache.get(job.source, download); job.contentHash = hashPdf(buffer);
    const prepared = await preprocessPdf(buffer, progress => Object.assign(job, progress));
    job.totalPages = prepared.totalPages; job.skipped = prepared.skipped;
    job.coordinateSystem = prepared.coordinateSystem;
    const work = batches(prepared.paragraphs); job.totalBatches = work.length; job.stage = 'checking';
    const seen = new Set(), checked = new Set();
    for (const batch of work) {
      if (Date.now() > job.expires) throw failure('This grammar check exceeded its processing time limit. Please retry later.', 503);
      const result = await languageTool.check(batch.text);
      job.languageToolVersion = result.version;
      for (const finding of findingsForBatch(batch, result.matches)) if (!seen.has(finding.id)) { seen.add(finding.id); job.findings.push(finding); }
      for (const entry of batch.entries) for (const span of entry.paragraph.spans) checked.add(span.page);
      job.completedBatches++; job.pagesChecked = checked.size;
    }
    job.counts = { total: job.findings.length, spelling: 0, grammar: 0, punctuation: 0, style: 0 };
    for (const f of job.findings) job.counts[f.category.toLowerCase()]++;
    job.grammarScore = !work.length ? null : Math.max(0, Math.round(100 * (1 - job.findings.length / Math.max(1, prepared.paragraphs.reduce((n, p) => n + p.text.split(/\s+/u).length, 0)))));
    job.status = 'completed'; job.stage = 'completed'; job.analyzedAt = new Date().toISOString();
    job.message = work.length ? null : 'No reliable complete prose was found. Scanned PDFs require manual review; OCR is not supported.';
  } catch (error) {
    job.status = 'failed'; job.stage = 'failed'; job.message = error.statusCode ? error.message : 'The grammar check could not read this PDF or reach the checking service. Please try again.';
    job.findings = []; // A failed check must not masquerade as a complete report.
  }
}
async function drain() {
  if (running) return; running = true;
  try {
    while (queue.length) {
      const job = queue.shift();
      try { await run(job); await reports.save(job.source, publicJob(job)); }
      catch (error) { console.error('Grammar result persistence failed:', error.code || 'storage error'); }
      finally { jobs.delete(keyFor(job.source)); await job.release(); }
    }
  } finally { running = false; }
}
async function start(source, { refresh = false } = {}) {
  const now = Date.now();
  const key = keyFor(source), existing = jobs.get(key);
  if (existing && ['queued', 'processing'].includes(existing.status)) return publicJob(existing);
  const saved = await reports.read(source);
  if (saved?.status === 'completed' && !refresh) return saved;
  if (queue.length >= 4) throw failure('The grammar checker is busy. Please try again shortly.', 429);
  const release = await reports.lock(source);
  if (!release) {
    const active = await reports.read(source);
    return active && ['queued', 'processing'].includes(active.status) ? active : { status: 'processing', findings: [], versionId: source.versionId, version: source.version };
  }
  try {
    const latest = await reports.read(source);
    if (latest?.status === 'completed' && !refresh) { await release(); return latest; }
    const job = { source, release, status: 'queued', stage: 'queued', manuscriptId: source.manuscriptId, versionId: source.versionId, version: source.version,
      findings: [], skipped: [], pagesChecked: 0, extractedPages: 0, totalPages: null, completedBatches: 0, totalBatches: null,
      expires: now + (Number(process.env.GRAMMAR_JOB_TIMEOUT_SECONDS) > 0 ? Number(process.env.GRAMMAR_JOB_TIMEOUT_SECONDS) : 7200) * 1000 };
    await reports.save(source, publicJob(job));
    jobs.set(key, job); queue.push(job); setImmediate(drain);
    return publicJob(job);
  } catch (error) { await release(); throw error; }
}
function scheduleUpload(studentId, manuscriptId, version) {
  if (!process.env.LANGUAGETOOL_URL) return;
  setImmediate(async () => {
    try {
      const source = await require('../models/grammarModel').currentVersion({ id: studentId, role: 'student' }, manuscriptId);
      if (source && (version === undefined || source.version === version)) await start(source);
    } catch (error) { console.error('Automatic grammar scheduling failed; manual check remains available:', error.code || 'service error'); }
  });
}
module.exports = { start, status, run, publicJob, download, scheduleUpload };
