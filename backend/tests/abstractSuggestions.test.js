const { test, before, after } = require('node:test');
require('./helpers/approvedAdviserSession')(test);
const assert = require('node:assert/strict');
const PDFDocument = require('pdfkit');
const express = require('express');
const jwt = require('jsonwebtoken');
const { Readable } = require('node:stream');
const service = require('../src/services/abstractSuggestionService');
const { extractPdfText, summaryPages } = require('../src/services/pdfTextService');
const db = require('../src/db/database');
const model = require('../src/models/studentManuscriptModel');
const storage = require('../src/services/r2Service');
const manuscriptModel = require('../src/models/manuscriptModel');
const assignment = require('../src/services/adviserAssignmentService');

const manuscript = 'This study addresses the monitoring of water quality in a local reservoir. Its objective is to develop an Internet of Things monitoring prototype that records temperature and acidity. The researchers used sensor calibration and field observations to evaluate the prototype. The manuscript reports successful transmission of readings during the field observations. It concludes that the prototype can support local water monitoring, while recommending further evaluation of sensor reliability.';
const summary = 'This study investigates the monitoring of water quality in a local reservoir through the development of an Internet of Things prototype. The research addresses the need to record environmental conditions and communicate observations for local monitoring activities. Its objective is to develop a system that records water temperature and acidity using connected sensors. The methodology combines sensor calibration with field observations to evaluate the operation of the proposed prototype. Calibration supports the preparation of the sensors, while observations provide evidence about the transmission of readings during use. The manuscript reports that the prototype successfully transmitted readings during the field observations. These findings support the stated capability of the prototype to communicate measurements for local monitoring. The study concludes that the proposed approach can support local water quality monitoring and recommends further evaluation of sensor reliability. The available findings are limited to the observations reported in the manuscript and do not establish performance across other reservoirs or monitoring conditions.';
const partial = 'The proposed research examines reservoir water quality monitoring using connected sensors. It aims to develop a prototype that records temperature and acidity. The available manuscript describes planned calibration and field observations without reporting findings or conclusions.';
function pdf(text = manuscript, pages = 1) {
  return new Promise(resolve => {
    const document = new PDFDocument({ compress: false }); const chunks = [];
    document.on('data', chunk => chunks.push(chunk)); document.on('end', () => resolve(Buffer.concat(chunks)));
    for (let page = 1; page <= pages; page++) { if (page > 1) document.addPage(); if (text) document.text(text + (page === pages && pages > 1 ? ' ENDING_RESULTS_MARKER: supported research conclusions.' : '')); }
    document.end();
  });
}
let bytes, server, base, captured, calls = 0, providerBody, responseValue = { summary, incomplete: false };
let providerFailure = null, storageReads = 0;
const originalFetch = global.fetch;
const originals = { execute: db.execute, active: model.assertActiveStudent, currentPdf: model.currentPdf, read: storage.getPdfObject, save: manuscriptModel.saveManuscript, status: assignment.status };
before(async () => {
  bytes = await pdf();
  process.env.JWT_SECRET = 'abstract-test-only'; process.env.OPENAI_API_KEY = 'test-only'; process.env.OPENAI_MODEL = 'configured-model';
  model.assertActiveStudent = async id => { if (id === 99) throw Object.assign(new Error('Inactive student'), { statusCode: 403 }); };
  db.execute = async (sql, params) => { assert(sql.includes("student_id = ? AND status = 'draft'")); return [params[0] === 1 ? [{ id: 1 }] : []]; };
  model.currentPdf = async () => ({ file_url: 'private-object' });
  storage.getPdfObject = async () => { storageReads++; return { Body: Readable.from([bytes]) }; };
  manuscriptModel.saveManuscript = async input => { captured = input; return 1; };
  assignment.status = async () => ({ canSubmit: true });
  global.fetch = async (url, options) => {
    if (!String(url).startsWith('https://api.openai.com')) return originalFetch(url, options);
    calls++; providerBody = JSON.parse(options.body);
    if (providerFailure) return { ok: false, status: providerFailure };
    return { ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(responseValue) } }] }) };
  };
  const app = express(); app.use('/api/manuscripts', require('../src/routes/manuscriptRoutes'));
  app.use((error, req, res, next) => res.status(error.statusCode || 400).json({ success: false, message: 'Request failed' }));
  server = app.listen(0); await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api/manuscripts`;
});
after(async () => {
  global.fetch = originalFetch; db.execute = originals.execute; model.assertActiveStudent = originals.active; model.currentPdf = originals.currentPdf; storage.getPdfObject = originals.read; manuscriptModel.saveManuscript = originals.save; assignment.status = originals.status;
  await new Promise(resolve => server.close(resolve)); await db.end();
});
async function request({ id = 10, role = 'student', token = true, draft, file = bytes, filename = 'study.pdf', mime = 'application/pdf', extra = {}, path = '/abstract-suggestions' } = {}) {
  const body = new FormData(); body.append('title', 'Reservoir monitoring');
  if (draft !== undefined) body.append('manuscriptId', String(draft));
  if (file !== null) body.append('pdf', new Blob([file], { type: mime }), filename);
  for (const [key, value] of Object.entries(extra)) body.append(key, value);
  const headers = token ? { Authorization: 'Bearer ' + jwt.sign({ id, role, email: 'test@example.invalid' }, process.env.JWT_SECRET) } : {};
  return fetch(base + path, { method: 'POST', headers, body });
}

test('valid uploaded PDF returns a bounded academic summary without saving or changing status', async () => {
  const response = await request({ extra: { abstract: 'Original abstract.' } });
  assert.equal(response.status, 200); assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await response.json(), { success: true, data: { summary, incomplete: false } });
  assert.equal(captured, undefined); assert.equal(storageReads, 0);
  assert.equal(providerBody.model, 'configured-model'); assert.equal(providerBody.max_completion_tokens, 2000);
  assert.equal(providerBody.response_format.json_schema.name, 'abstract_summary');
  const content = JSON.parse(providerBody.messages[1].content);
  assert.equal(content.existingAbstract, 'Original abstract.'); assert(content.manuscriptExcerpts.includes('sensor calibration'));
  assert.match(providerBody.messages[0].content, /Never invent findings/);
});
test('only authenticated active students may request suggestions', async () => {
  assert.equal((await request({ token: false })).status, 401);
  for (const role of ['adviser', 'department_head', 'admin']) assert.equal((await request({ role })).status, 403);
  assert.equal((await request({ id: 99 })).status, 403);
});
test('owned drafts reuse private PDF; nonowned/noneditable drafts never read storage or call AI', async () => {
  assert.equal((await request({ id: 20, draft: 1, file: null })).status, 200); assert.equal(storageReads, 1);
  const before = calls;
  assert.equal((await request({ id: 21, draft: 2 })).status, 404);
  assert.equal((await request({ id: 22, draft: 'bad' })).status, 400);
  assert.equal(calls, before); assert.equal(storageReads, 1);
});
test('empty, unreadable, scanned and meaningless PDFs do not reach OpenAI', async () => {
  const before = calls;
  for (const [id, file, status] of [[30, Buffer.alloc(0), 400], [31, Buffer.from('%PDF-invalid'), 422], [32, await pdf(''), 422], [33, await pdf('12345 '.repeat(50)), 422]]) {
    assert.equal((await request({ id, file })).status, status);
  }
  assert.equal(calls, before);
});
test('missing files, invalid uploads, malformed metadata and overlarge PDFs fail', async () => {
  const emptyRequest = await fetch(base + '/abstract-suggestions', { method: 'POST', headers: { Authorization: 'Bearer ' + jwt.sign({ id: 44, role: 'student', email: 'test@example.invalid' }, process.env.JWT_SECRET) } });
  assert.equal(emptyRequest.status, 400);
  assert.equal((await request({ id: 40, file: null })).status, 400);
  assert.equal((await request({ id: 41, file: Buffer.from('fake') })).status, 400);
  assert.equal((await request({ id: 42, filename: 'study.txt', mime: 'text/plain' })).status, 400);
  assert.equal((await request({ id: 43, extra: { abstract: 'a'.repeat(10001) } })).status, 400);
  await assert.rejects(service.suggest({ buffer: Buffer.alloc(50 * 1024 * 1024 + 1) }), { statusCode: 400 });
});
test('long manuscripts include closing evidence and send at most 16,000 text characters', async () => {
  const long = await pdf(manuscript.repeat(6), 40);
  const text = await extractPdfText(long, { purpose: 'summary' });
  assert(text.includes('ENDING_RESULTS_MARKER')); assert(text.length <= 16000);
  assert.equal(await extractPdfText(long, { purpose: 'summary' }), text);
  assert(summaryPages(40).includes(40)); assert(summaryPages(40).length <= 12);
  await service.suggest({ buffer: long, title: 't'.repeat(1000), abstract: 'a'.repeat(8000) });
  const content = JSON.parse(providerBody.messages[1].content);
  assert.equal(content.title.length, 500); assert.equal(content.existingAbstract.length, 4000); assert(content.manuscriptExcerpts.length <= 16000);
});

test('summary sampling reuses the shared extraction cache without changing keyword excerpts', async () => {
  const file = await pdf(manuscript, 3);
  const keywords = await extractPdfText(file);
  const abstract = await extractPdfText(file, { purpose: 'summary' });
  assert(abstract.includes('sensor calibration')); assert.equal(await extractPdfText(file), keywords);
  assert.equal(await extractPdfText(file, { purpose: 'summary' }), abstract);
});
test('incomplete manuscripts allow shorter supported summaries and label their limitations', async () => {
  responseValue = { summary: partial, incomplete: true };
  try {
    const response = await request({ id: 50, file: await pdf(partial) });
    assert.equal(response.status, 200); assert.deepEqual((await response.json()).data, responseValue);
    assert.match(providerBody.messages[0].content, /lacks findings\/conclusions/);
  } finally { responseValue = { summary, incomplete: false }; }
});
test('repeated summary requests return 429 with Retry-After', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await request({ id: 60 })).status, 200);
  const response = await request({ id: 60 }); assert.equal(response.status, 429); assert(response.headers.get('Retry-After'));
});
test('simultaneous requests are limited without changing the keyword request budget', () => {
  const limit = require('../src/middleware/keywordSuggestionLimit').createSuggestionLimit('summary');
  let release, allowed = 0, rejected;
  const response = { once: (event, handler) => { release = handler; }, setHeader() {}, status(status) { rejected = status; return this; }, json() {} };
  limit({ user: { id: 1 } }, response, () => allowed++);
  limit({ user: { id: 1 } }, response, () => allowed++);
  assert.equal(allowed, 1); assert.equal(rejected, 429); release();
  limit({ user: { id: 1 } }, response, () => allowed++); assert.equal(allowed, 2);
});
test('provider errors and timeouts are sanitized; response schema, word limits and completion are validated', async () => {
  for (const status of [429, 500]) {
    providerFailure = status;
    try { assert.equal((await request({ id: 70 + status })).status, status === 429 ? 429 : 503); } finally { providerFailure = null; }
  }
  await assert.rejects(service.suggest({ buffer: bytes }, async () => { throw new Error('private-provider-details'); }), error => error.statusCode === 503 && !error.message.includes('private-provider-details'));
  for (const choice of [{ finish_reason: 'length', message: { content: '{}' } }, { finish_reason: 'stop', message: { refusal: 'no' } }, { finish_reason: 'stop', message: { content: '{' } }]) {
    await assert.rejects(service.suggest({ buffer: bytes }, async () => ({ ok: true, json: async () => ({ choices: [choice] }) })), { statusCode: 502 });
  }
  for (const value of [null, {}, { summary: partial, incomplete: false }, { summary: 'word '.repeat(251), incomplete: true }, { summary, incomplete: 'false' }, { summary, incomplete: false, extra: 'invalid' }]) assert.throws(() => service.validateSummary(value), { statusCode: 502 });
  assert.equal(service.validateSummary({ summary: '\n' + summary + '  ', incomplete: false }).summary, summary);
});
test('missing OpenAI configuration fails gracefully without a provider request', async () => {
  const key = process.env.OPENAI_API_KEY; delete process.env.OPENAI_API_KEY;
  try { await assert.rejects(service.suggest({ buffer: bytes }), { statusCode: 503 }); } finally { process.env.OPENAI_API_KEY = key; }
});
test('manually edited accepted abstract uses existing draft/submission metadata and workflow', async () => {
  const edited = partial + ' The student has reviewed this suggested text.';
  for (const [path, status] of [['/drafts', 'draft'], ['/', 'submitted']]) {
    const response = await request({ id: 80, draft: 1, path, file: null, extra: { abstract: edited, authorIds: '[80]', programId: '1', departmentId: '1' } });
    assert.equal(response.status, 200); assert.equal(captured.abstract, edited); assert.equal(captured.status, status);
  }
});
