const { test, before, after } = require('node:test');
require('./helpers/approvedAdviserSession')(test);
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const PDFDocument = require('pdfkit');
let server, base, bytes;
const keywordService = require('../src/services/keywordSuggestionService');
const originalSuggest = keywordService.suggest;
const words = ['repository', 'metadata', 'research', 'archives', 'manuscripts'];
before(async () => {
  process.env.JWT_SECRET = 'historical-analysis-test';
  bytes = await new Promise(resolve => {
    const pdf = new PDFDocument(); const chunks = [];
    pdf.on('data', chunk => chunks.push(chunk)); pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.text('A STUDENT RESEARCH REPOSITORY MANAGEMENT SYSTEM'); pdf.end();
  });
  keywordService.suggest = async input => { assert.deepEqual(input.buffer, bytes); return words; };
  const app = express(); app.use('/api/admin/repository', require('../src/routes/historicalImportRoutes'));
  app.use((error, req, res, next) => res.status(error.statusCode || 400).json({ success: false, message: error.message }));
  server = app.listen(0); await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api/admin/repository/historical`;
});
after(async () => {
  keywordService.suggest = originalSuggest;
  await new Promise(resolve => server.close(resolve));
  await require('../src/db/database').end();
});
async function request(path, { role = 'admin', id = 1, token = true, file = bytes, title = 'Research', abstract = '' } = {}) {
  const body = new FormData(); body.set('title', title); body.set('abstract', abstract);
  if (file) body.set('pdf', new Blob([file], { type: 'application/pdf' }), 'study.pdf');
  return fetch(base + path, { method: 'POST', body, headers: token ? { Authorization: 'Bearer ' + jwt.sign({ id, role, email: 'admin@example.invalid' }, process.env.JWT_SECRET) } : {} });
}
test('both analysis endpoints enforce authentication and admin roles', async () => {
  for (const path of ['/extract-metadata', '/keyword-suggestions']) {
    assert.equal((await request(path, { token: false })).status, 401);
    for (const role of ['student', 'adviser', 'department_head']) assert.equal((await request(path, { role })).status, 403);
  }
});
test('admin aliases can extract and suggest from attached PDF without a student account', async () => {
  for (const role of ['admin', 'administrator']) {
    const extracted = await request('/extract-metadata', { role });
    assert.equal(extracted.status, 200); assert.equal(extracted.headers.get('cache-control'), 'private, no-store');
    assert.equal((await extracted.json()).success, true);
    const response = await request('/keyword-suggestions', { role });
    assert.equal(response.status, 200); assert.deepEqual((await response.json()).data.keywords, words);
  }
});
test('missing PDF and invalid metadata fail with validation errors', async () => {
  assert.equal((await request('/extract-metadata', { id: 20, file: null })).status, 400);
  assert.equal((await request('/extract-metadata', { id: 21, file: Buffer.from('invalid') })).status, 400);
  assert.equal((await request('/keyword-suggestions', { id: 22, file: null })).status, 400);
  assert.equal((await request('/keyword-suggestions', { id: 23, title: 'x'.repeat(501) })).status, 400);
  assert.equal((await request('/keyword-suggestions', { id: 24, abstract: 'x'.repeat(10001) })).status, 400);
});
test('admin analysis requests are rate limited', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await request('/keyword-suggestions', { id: 30 })).status, 200);
  assert.equal((await request('/keyword-suggestions', { id: 30 })).status, 429);
});
test('import extraction returns a Title Case title and a formatting summary', async () => {
  const cover = await new Promise(resolve => {
    const pdf = new PDFDocument(); const chunks = [];
    pdf.on('data', chunk => chunks.push(chunk)); pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.font('Helvetica-Bold').fontSize(20).text('MEDIREMIND: AN IOT-BASED MEDICATION REMINDER', 72, 180, { align: 'center' });
    pdf.text('SYSTEM FOR THE EVSU BSIT PROGRAM', { align: 'center' }); pdf.end();
  });
  const response = await request('/extract-metadata', { id: 30, file: cover });
  const { data } = await response.json();
  assert.equal(data.title, 'MediRemind: An IoT-Based Medication Reminder System for the EVSU BSIT Program');
  assert.equal(data.formatting.title, 'title-case');
});
