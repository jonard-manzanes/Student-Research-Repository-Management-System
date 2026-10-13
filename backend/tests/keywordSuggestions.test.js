const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const PDFDocument = require('pdfkit');
const express = require('express');
const jwt = require('jsonwebtoken');
const { Readable } = require('node:stream');
const { extractPdfText } = require('../src/services/pdfTextService');
const service = require('../src/services/keywordSuggestionService');
const words = ['machine learning', 'random forest', 'crop disease detection', 'image classification', 'precision agriculture'];
const paragraph = 'This study evaluates random forest machine learning for crop disease detection using image classification in precision agriculture. The methodology compares classification accuracy on annotated leaf images.';
function pdf(text = paragraph) {
  return new Promise(resolve => { const d = new PDFDocument(); const chunks = []; d.on('data', c => chunks.push(c)); d.on('end', () => resolve(Buffer.concat(chunks))); if (text) d.text(text); d.end(); });
}
let bytes, server, base, calls = 0, captured;
const db = require('../src/db/database');
const model = require('../src/models/studentManuscriptModel');
const storage = require('../src/services/r2Service');
const manuscriptModel = require('../src/models/manuscriptModel');
const assignment = require('../src/services/adviserAssignmentService');
const originalFetch = global.fetch;
const originals = { execute: db.execute, active: model.assertActiveStudent, currentPdf: model.currentPdf, getPdf: storage.getPdfObject, save: manuscriptModel.saveManuscript, status: assignment.status };
before(async () => {
  bytes = await pdf();
  process.env.JWT_SECRET = 'keyword-test-only'; process.env.OPENAI_API_KEY = 'test-only'; process.env.OPENAI_MODEL = 'configured-model';
  model.assertActiveStudent = async id => { if (id === 99) throw Object.assign(new Error('Inactive'), { statusCode: 403 }); };
  db.execute = async (sql, params) => [params[0] === 1 ? [{ id: 1 }] : []];
  model.currentPdf = async () => ({ file_url: 'private-object' });
  storage.getPdfObject = async () => ({ Body: Readable.from([bytes]) });
  manuscriptModel.saveManuscript = async input => { captured = input; return 1; };
  assignment.status = async () => ({ canSubmit: true });
  global.fetch = async (url, options) => {
    if (!String(url).startsWith('https://api.openai.com')) return originalFetch(url, options);
    calls++; const body = JSON.parse(options.body);
    assert.equal(body.model, 'configured-model'); assert.equal(body.response_format.type, 'json_schema');
    assert(JSON.parse(body.messages[1].content).manuscriptText.includes('random forest'));
    return { ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ keywords: words }) } }] }) };
  };
  const app = express(); app.use('/api/manuscripts', require('../src/routes/manuscriptRoutes'));
  app.use((error, req, res, next) => res.status(400).json({ success: false, message: error.message }));
  server = app.listen(0); await new Promise(resolve => server.once('listening', resolve)); base = `http://127.0.0.1:${server.address().port}/api/manuscripts`;
});
after(async () => {
  global.fetch = originalFetch; db.execute = originals.execute; model.assertActiveStudent = originals.active; model.currentPdf = originals.currentPdf; storage.getPdfObject = originals.getPdf; manuscriptModel.saveManuscript = originals.save; assignment.status = originals.status;
  await new Promise(resolve => server.close(resolve)); await db.end();
});
async function request({ id = 10, role = 'student', token = true, draft, file = bytes, path = '/keyword-suggestions', extra = {} } = {}) {
  const body = new FormData(); body.append('title', 'Crop disease detection');
  if (draft) body.append('manuscriptId', String(draft));
  if (file !== null) body.append('pdf', new Blob([file], { type: 'application/pdf' }), 'study.pdf');
  for (const [key, value] of Object.entries(extra)) body.append(key, value);
  const headers = token ? { Authorization: 'Bearer ' + jwt.sign({ id, role, email: 'test@example.invalid' }, process.env.JWT_SECRET) } : {};
  return fetch(base + path, { method: 'POST', headers, body });
}
test('real PDF extraction and cache reuse', async () => { assert((await extractPdfText(bytes)).includes('random forest')); assert.equal(await extractPdfText(bytes), await extractPdfText(bytes)); });
test('invalid and empty PDFs fail before AI', async () => {
  for (const data of [Buffer.alloc(0), Buffer.from('not a pdf')]) await assert.rejects(extractPdfText(data), { statusCode: 400 });
  await assert.rejects(extractPdfText(Buffer.from('%PDF-invalid')), { statusCode: 422 });
  await assert.rejects(service.suggest({ buffer: await pdf('') }), { statusCode: 422 });
});
test('normalize duplicates, invalid types and counts', () => {
  assert.deepEqual(service.normalizeKeywords([...words, ' Machine   Learning ']), words);
  for (const value of [[], ['research'], [...words, 1], [...words, 'bad,keyword'].slice(1)]) assert.throws(() => service.normalizeKeywords(value));
});
test('protected upload returns structured keywords without saving metadata', async () => {
  const response = await request(); assert.equal(response.status, 200); assert.deepEqual((await response.json()).data.keywords, words); assert.equal(captured, undefined);
});
test('authentication, role and active student checks', async () => {
  assert.equal((await request({ token: false })).status, 401);
  assert.equal((await request({ role: 'adviser' })).status, 403);
  assert.equal((await request({ id: 99 })).status, 403);
});
test('owned draft reuses private PDF; unauthorized/invalid draft is rejected before AI', async () => {
  assert.equal((await request({ id: 20, draft: 1, file: null })).status, 200);
  const before = calls;
  assert.equal((await request({ id: 21, draft: 2 })).status, 404);
  assert.equal((await request({ id: 22, draft: 'bad' })).status, 400); assert.equal(calls, before);
});
test('missing/invalid uploads and input bounds', async () => {
  assert.equal((await request({ id: 30, file: null })).status, 400);
  assert.equal((await request({ id: 31, file: Buffer.from('fake') })).status, 400);
  assert.equal((await request({ id: 32, extra: { abstract: 'a'.repeat(10001) } })).status, 400);
});
test('repeated requests limited to five attempts', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await request({ id: 40 })).status, 200);
  const response = await request({ id: 40 }); assert.equal(response.status, 429); assert(response.headers.get('Retry-After'));
});
test('AI failures, timeout, refusal, truncated and malformed JSON are sanitized', async () => {
  await assert.rejects(service.suggest({ buffer: bytes }, async () => { throw new Error('private details'); }), { statusCode: 503 });
  await assert.rejects(service.suggest({ buffer: bytes }, async () => ({ ok: false, status: 429 })), { statusCode: 429 });
  for (const choice of [{ finish_reason: 'length', message: {} }, { finish_reason: 'stop', message: { refusal: 'no' } }, { finish_reason: 'stop', message: { content: '{' } }]) {
    await assert.rejects(service.suggest({ buffer: bytes }, async () => ({ ok: true, json: async () => ({ choices: [choice] }) })), { statusCode: 502 });
  }
});
test('accepted keywords go through existing submission metadata', async () => {
  const response = await request({ id: 50, path: '/', file: null, draft: 1, extra: { keywords: JSON.stringify(words), authorIds: '[50]', programId: '1', departmentId: '1' } });
  assert.equal(response.status, 200); assert.equal(captured.keywords, words.join(', ')); assert.equal(captured.status, 'submitted');
});
