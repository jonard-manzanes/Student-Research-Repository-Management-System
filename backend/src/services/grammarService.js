const storage = require('./r2Service');
const { preprocessPdf } = require('./grammarPreprocessingService');
const { hashPdf } = require('./pdfDocumentService');
const languageTool = require('./languageToolService');
const { batches, findingsForBatch } = require('./grammarFindingService');
const { failure } = require('./pdfTextService');
const jobs = new Map(), queue = [];
let running = false;
const keyFor = source => `${source.versionId}:${source.fileUrl}:layout-v1`;
function publicJob(job) {
  if (!job) return { status: 'idle', findings: [] };
  const { source, expires, ...result } = job; return result;
}
function status(source) {
  const key = keyFor(source), job = jobs.get(key);
  if (job?.expires < Date.now() && !['queued', 'processing'].includes(job.status)) { jobs.delete(key); return publicJob(null); }
  return publicJob(job);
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
    const buffer = await download(job.source); job.contentHash = hashPdf(buffer);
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
    job.status = 'completed'; job.stage = 'completed'; job.analyzedAt = new Date().toISOString();
    job.message = work.length ? null : 'No reliable complete prose was found. Scanned PDFs require manual review; OCR is not supported.';
  } catch (error) {
    job.status = 'failed'; job.stage = 'failed'; job.message = error.statusCode ? error.message : 'The grammar check could not read this PDF or reach the checking service. Please try again.';
    job.findings = []; // A failed check must not masquerade as a complete report.
  }
}
async function drain() {
  if (running) return; running = true;
  try { while (queue.length) await run(queue.shift()); } finally { running = false; }
}
function start(source) {
  const now = Date.now();
  for (const [key, job] of jobs) if (job.expires < now && !['queued', 'processing'].includes(job.status)) jobs.delete(key);
  const key = keyFor(source), existing = jobs.get(key);
  if (existing && existing.status !== 'failed') return publicJob(existing);
  if (queue.length >= 4) throw failure('The grammar checker is busy. Please try again shortly.', 429);
  if (jobs.size >= 20 && !existing) {
    const oldest = [...jobs].find(([, job]) => !['queued', 'processing'].includes(job.status));
    if (oldest) jobs.delete(oldest[0]); else throw failure('The grammar checker is busy. Please try again shortly.', 429);
  }
  const job = { source, status: 'queued', stage: 'queued', manuscriptId: source.manuscriptId, versionId: source.versionId, version: source.version,
    findings: [], skipped: [], pagesChecked: 0, extractedPages: 0, totalPages: null, completedBatches: 0, totalBatches: null,
    expires: now + 30 * 60 * 1000 };
  jobs.set(key, job); queue.push(job); setImmediate(drain);
  return publicJob(job);
}
module.exports = { start, status, run, publicJob, download };
