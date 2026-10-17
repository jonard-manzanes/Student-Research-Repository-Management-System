const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const model = require('../src/models/studentManuscriptModel');
const storage = require('../src/services/r2Service');
const db = require('../src/db/database');
const original = { active: model.assertActiveStudent, pdf: model.currentPdf, get: storage.getPdfObject, secret: process.env.JWT_SECRET, log: process.env.PDF_PREVIEW_LOG };
let server, url, downloads = 0;
let version = { id: 101, version_number: 1, document_sha256: 'a'.repeat(64), file_name: 'private.pdf', file_url: 'immutable/version1.pdf' };
const token = id => require('jsonwebtoken').sign({ id, email: 'test@example.invalid', role: 'student' }, process.env.JWT_SECRET);
before(async () => {
  process.env.JWT_SECRET = 'pdf-preview-fixture';
  process.env.PDF_PREVIEW_LOG = 'true';
  model.assertActiveStudent = async id => { if (id === 99) throw Object.assign(new Error('Inactive account'), { statusCode: 403 }); };
  model.currentPdf = async (studentId, manuscriptId) => studentId === 1 && manuscriptId === 1 ? version : null;
  storage.getPdfObject = async () => { downloads++; return { Body: Readable.from([Buffer.from('%PDF-fixture')]) }; };
  const app = require('express')();
  app.use(require('cors')());
  app.get('/api/manuscripts/:id/file', require('../src/middleware/authMiddleware'), require('../src/middleware/roleMiddleware')('student'), require('../src/controllers/studentManuscriptController').file);
  server = app.listen(0); await new Promise(resolve => server.once('listening', resolve));
  url = `http://127.0.0.1:${server.address().port}/api/manuscripts/1/file`;
});
after(async () => {
  model.assertActiveStudent = original.active; model.currentPdf = original.pdf; storage.getPdfObject = original.get;
  if (original.secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = original.secret;
  if (original.log === undefined) delete process.env.PDF_PREVIEW_LOG; else process.env.PDF_PREVIEW_LOG = original.log;
  await new Promise(resolve => server.close(resolve)); await db.end();
});
test('HTTP logs: first GET 200 reads R2; authorized revisit 304 sends no PDF or R2 request', async () => {
  const headers = { Authorization: 'Bearer ' + token(1) };
  const first = await fetch(url, { headers });
  assert.equal(first.status, 200); assert.equal(await first.text(), '%PDF-fixture'); assert.equal(downloads, 1);
  assert.equal(first.headers.get('Cache-Control'), 'private, no-store');
  assert.match(first.headers.get('Vary'), /Authorization/);
  assert.match(first.headers.get('Access-Control-Expose-Headers'), /ETag/);
  assert.equal(first.headers.get('X-Manuscript-Version'), '1');
  assert.equal(first.headers.get('X-Manuscript-Version-Id'), '101');
  const etag = first.headers.get('ETag'); assert.match(etag, /^W\/"[a-f0-9]{64}"$/);
  const second = await fetch(url, { headers: { ...headers, 'If-None-Match': etag } });
  assert.equal(second.status, 304); assert.equal((await second.arrayBuffer()).byteLength, 0); assert.equal(downloads, 1);
  console.info('[pdf-preview-test] HTTP 200 -> 304; R2 GET count 1 -> 1; revisit body 0 bytes');
  version = { ...version, id: 102, version_number: 2, document_sha256: 'b'.repeat(64), file_url: 'immutable/version2.pdf' };
  const revised = await fetch(url, { headers: { ...headers, 'If-None-Match': etag } });
  assert.equal(revised.status, 200); await revised.arrayBuffer(); assert.equal(downloads, 2);
  assert.notEqual(revised.headers.get('ETag'), etag);
});
test('authorization is checked before any conditional response, including revoked access', async () => {
  const response = await fetch(url, { headers: { Authorization: 'Bearer ' + token(1) } });
  await response.arrayBuffer(); const before = downloads;
  for (const [id, status] of [[2, 404], [99, 403]]) {
    const denied = await fetch(url, { headers: { Authorization: 'Bearer ' + token(id), 'If-None-Match': response.headers.get('ETag') } });
    assert.equal(denied.status, status);
  }
  assert.equal((await fetch(url)).status, 401); assert.equal(downloads, before);
});
