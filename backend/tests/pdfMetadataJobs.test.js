const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createManager } = require('../src/services/pdfMetadataJobs');
const PDF = require('pdfkit');
const bytes = Buffer.from('%PDF-test');
function setup(t, options = {}) {
  const workers = [];
  const manager = createManager({ makeWorker: () => {
    const worker = new EventEmitter(); worker.terminate = async () => { worker.stopped = true; };
    workers.push(worker); return worker;
  }, ...options });
  t.after(() => manager.close()); return { manager, workers };
}
test('jobs return immediately, isolate users, reject bad PDFs and bound concurrency', t => {
  const { manager, workers } = setup(t);
  assert.throws(() => manager.start(1, Buffer.from('not-pdf')), { statusCode: 400 });
  const first = manager.start(1, bytes);
  assert.equal(first.status, 'processing'); assert.equal(first.result, undefined);
  assert.throws(() => manager.read(2, first.jobId), { statusCode: 404 });
  assert.throws(() => manager.start(1, bytes), { statusCode: 429 });
  manager.start(2, bytes); assert.throws(() => manager.start(3, bytes), { statusCode: 429 });
  workers[0].emit('message', { result: { title: 'Extracted', abstract: null, warnings: [] } });
  assert.equal(manager.read(1, first.jobId).result.title, 'Extracted');
  assert.equal(workers[0].stopped, true); manager.start(3, bytes);
});
test('worker errors, exits, deadlines and expired results produce bounded failures', async t => {
  const { manager, workers } = setup(t, { timeoutMs: 10, ttlMs: 10000 });
  const first = manager.start(1, bytes); workers[0].emit('error', new Error('private internal details'));
  const failed = manager.read(1, first.jobId); assert.equal(failed.status, 'failed'); assert(!failed.message.includes('private'));
  const second = manager.start(2, bytes); workers[1].emit('exit', 1);
  assert.equal(manager.read(2, second.jobId).status, 'failed');
  const third = manager.start(3, bytes);
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(manager.read(3, third.jobId).status, 'failed');
  assert.equal(workers[2].stopped, true);
  const later = Date.now() + 20000;
  t.mock.method(Date, 'now', () => later);
  assert.throws(() => manager.read(3, third.jobId), { statusCode: 404 });
});
test('real worker extracts PDF metadata without running parsing in the request thread', async t => {
  const manager = createManager(); t.after(() => manager.close());
  const buffer = await new Promise(resolve => {
    const document = new PDF(); const chunks = [];
    document.on('data', chunk => chunks.push(chunk)); document.on('end', () => resolve(Buffer.concat(chunks)));
    document.fontSize(20).text('RESEARCH MANUSCRIPT MANAGEMENT SYSTEM', { align: 'center' });
    document.moveDown().fontSize(16).text('ABSTRACT');
    document.fontSize(12).text('This study examines academic manuscript submission and document retrieval in a university research repository. The researchers evaluated the system with students and advisers to identify improvements in access and record management. The results support clear and consistent workflows for participating departments.');
    document.moveDown().fontSize(16).text('INTRODUCTION'); document.end();
  });
  const queued = manager.start(1, buffer);
  let result;
  for (let i = 0; i < 100; i++) {
    result = manager.read(1, queued.jobId); if (result.status !== 'processing') break;
    await new Promise(resolve => setTimeout(resolve, 30));
  }
  assert.equal(result.status, 'completed'); assert.match(result.result.abstract, /This study examines/);
});
