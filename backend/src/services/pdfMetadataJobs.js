const { Worker } = require('node:worker_threads');
const { randomUUID } = require('node:crypto');
const { validatePdf } = require('./pdfDocumentService');
const { failure } = require('./pdfTextService');

function createManager({ makeWorker = buffer => new Worker(require.resolve('./pdfMetadataWorker'), { workerData: buffer }), timeoutMs = 180000, ttlMs = 900000 } = {}) {
  const jobs = new Map(); let active = 0;
  function cleanup() {
    for (const [id, job] of jobs) if (job.expires <= Date.now() && job.status !== 'processing') jobs.delete(id);
  }
  function present(job) {
    return { jobId: job.id, status: job.status, ...(job.result ? { result: job.result } : {}), ...(job.message ? { message: job.message } : {}) };
  }
  function start(userId, buffer) {
    validatePdf(buffer); cleanup();
    if (active >= 2 || [...jobs.values()].some(job => job.userId === userId && job.status === 'processing')) throw failure('PDF extraction is busy. Please retry shortly.', 429);
    if (jobs.size >= 32) {
      const oldest = [...jobs.values()].find(job => job.status !== 'processing');
      if (oldest) jobs.delete(oldest.id);
    }
    let worker;
    try { worker = makeWorker(buffer); } catch { throw failure('PDF extraction could not start. Please retry.', 503); }
    const job = { id: randomUUID(), userId, status: 'processing', expires: Date.now() + ttlMs };
    jobs.set(job.id, job); active++;
    const finish = (result, message) => {
      if (job.status !== 'processing') return;
      clearTimeout(job.timer); active--;
      job.status = message ? 'failed' : 'completed'; job.result = result; job.message = message;
      job.expires = Date.now() + ttlMs;
      void worker.terminate().catch(() => {});
    };
    job.stop = () => finish(null, 'PDF extraction was interrupted. Please retry.');
    job.timer = setTimeout(() => finish(null, 'PDF extraction exceeded its processing limit. Try another PDF or enter the details manually.'), timeoutMs);
    job.timer.unref();
    worker.once('message', data => {
      if (data?.result && typeof data.result === 'object') finish(data.result);
      else finish(null, 'The PDF could not be extracted. Reselect the file and retry.');
    });
    worker.once('error', () => finish(null, 'The PDF extraction worker failed. Please retry.'));
    worker.once('exit', () => { if (job.status === 'processing') finish(null, 'The PDF extraction worker stopped. Please retry.'); });
    return present(job);
  }
  function read(userId, id) {
    cleanup(); const job = jobs.get(id);
    if (!job || job.userId !== userId) throw failure('Extraction job expired or was not found. Reselect the PDF to retry.', 404);
    return present(job);
  }
  function close() { for (const job of jobs.values()) if (job.status === 'processing') job.stop(); jobs.clear(); }
  return { start, read, close };
}
module.exports = { ...createManager(), createManager };
