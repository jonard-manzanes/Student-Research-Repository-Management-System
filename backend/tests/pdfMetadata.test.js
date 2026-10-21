const { test, before, after } = require('node:test');
require('./helpers/approvedAdviserSession')(test);
const assert = require('node:assert/strict');
const PDFDocument = require('pdfkit');
const { extractPdfMetadata, normalize } = require('../src/services/pdfMetadataService');
const title = 'A RESEARCH REPOSITORY MANAGEMENT SYSTEM FOR STUDENT MANUSCRIPTS';
const formattedTitle = 'A Research Repository Management System for Student Manuscripts';
const paragraph = 'This study examines the management of student research manuscripts in an academic repository. The researchers evaluated document retrieval and submission workflows using a structured assessment. Results demonstrate improved access to research materials and consistent record management across participating departments.';
async function fixture({ page = 5, bookmark = false, toc = false, multi = false, missing = false, blank = false, graphics = false, total = 16, headingless = false } = {}) {
  return new Promise(resolve => {
    const doc = new PDFDocument({ autoFirstPage: false });
    const chunks = []; doc.on('data', c => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks)));
    for (let p = 1; p <= total; p++) {
      doc.addPage();
      if (blank) {
        doc.rect(72, 72, 300, 400).fill('#dddddd');
        doc.image(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1kAAAAASUVORK5CYII=', 'base64'), 80, 80, { width: 100 });
        continue;
      }
      if (p === 1) {
        doc.fontSize(14).text('EASTERN VISAYAS STATE UNIVERSITY', 72, 65, { align: 'center' });
        doc.font('Helvetica-Bold').fontSize(20).text('A RESEARCH REPOSITORY MANAGEMENT', 72, 180, { align: 'center' });
        doc.text('SYSTEM FOR STUDENT MANUSCRIPTS', { align: 'center' });
        doc.font('Helvetica').fontSize(12).text('Submitted in fulfillment of the degree requirements', 72, 370, { align: 'center' });
        doc.text('By', { align: 'center' }); doc.text('Juan Dela Cruz', { align: 'center' });
        doc.text('October 2026', { align: 'center' });
      } else if (toc && p === 2) {
        doc.fontSize(16).text('TABLE OF CONTENTS'); doc.fontSize(12).text('ABSTRACT .......................... ' + page);
        doc.text('INTRODUCTION ....................... 15');
      } else if (!missing && p === page) {
        if (bookmark) doc.outline.addItem('ABSTRACT');
        if (!headingless) doc.font('Helvetica-Bold').fontSize(16).text('ABSTRACT', { align: 'center' });
        doc.moveDown().font('Helvetica').fontSize(12).text(paragraph);
        if (!multi) doc.moveDown().font('Helvetica-Bold').fontSize(16).text('INTRODUCTION');
      } else if (!missing && multi && p === page + 1) {
        doc.fontSize(12).text(paragraph); doc.moveDown().font('Helvetica-Bold').fontSize(16).text('INTRODUCTION');
        doc.font('Helvetica').fontSize(12).text('This introduction is not part of the abstract.');
      } else {
        doc.font('Helvetica').fontSize(12).text('This page describes research procedures and supporting materials.');
        if (graphics) {
          doc.rect(90, 260, 80, 40).stroke(); doc.text('Table 1: Assessment data', 72, 320);
          doc.text('Measure                 Value\nRetrieval time          12 seconds');
          doc.image(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1kAAAAASUVORK5CYII=', 'base64'), 80, 450, { width: 100 });
        }
      }
    }
    doc.end();
  });
}
for (const [name, options] of [
  ['embedded bookmarks', { bookmark: true }], ['without bookmarks', {}], ['printed TOC', { toc: true }],
  ['abstract on page 9', { page: 9 }], ['abstract beyond page 10', { page: 14 }],
  ['multipage abstract', { multi: true }], ['tables and diagrams', { graphics: true }],
  ['400 page manuscript', { page: 350, total: 400, bookmark: true }],
  ['400 pages without bookmarks', { page: 350, total: 400 }],
  ['bookmark without a printed abstract heading', { bookmark: true, headingless: true }],
]) test(name, async () => {
  const result = await extractPdfMetadata(await fixture(options));
  assert.equal(result.title, title);
  assert.equal(result.titlePage, 1);
  assert.equal(result.abstractPage, options.page || 5);
  assert(normalize(result.abstract).startsWith(paragraph));
  assert.equal(normalize(result.abstract), options.multi ? paragraph + ' ' + paragraph : paragraph);
  assert(result.titleConfidence >= .7); assert(result.abstractConfidence >= .8);
  if (options.bookmark) assert.equal(result.extractionMethod.abstract, 'bookmark');
});
test('missing abstract and image-only PDF have clear manual-entry status', async () => {
  assert.equal((await extractPdfMetadata(await fixture({ missing: true }))).abstract, null);
  const result = await extractPdfMetadata(await fixture({ blank: true }));
  assert.equal(result.status, 'no_text'); assert.equal(result.title, null); assert.equal(result.abstract, null);
  assert(result.warnings.some(w => w.includes('manually')));
});
test('double-spaced PDF abstract becomes clean paragraphs without changing its text', async () => {
  const bytes = await new Promise(resolve => {
    const doc = new PDFDocument(); const chunks = [];
    doc.on('data', chunk => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.font('Helvetica-Bold').fontSize(16).text('ABSTRACT');
    doc.moveDown().font('Helvetica').fontSize(12).text(paragraph, { lineGap: 12 });
    doc.moveDown(1).text(paragraph, { lineGap: 12 });
    doc.moveDown().font('Helvetica-Bold').fontSize(16).text('INTRODUCTION');
    doc.end();
  });
  const result = await extractPdfMetadata(bytes);
  assert.equal(result.abstract, paragraph + '\n\n' + paragraph);
  assert.equal(result.abstractPage, 1);
  assert.equal(result.extractionMethod.abstract, 'heading-layout');
});
test('invalid, oversized and corrupt uploads fail safely; cache results cannot be mutated', async () => {
  await assert.rejects(extractPdfMetadata(Buffer.from('bad')), { statusCode: 400 });
  await assert.rejects(extractPdfMetadata(Buffer.alloc(51 * 1024 * 1024)), { statusCode: 400 });
  assert.equal((await extractPdfMetadata(Buffer.from('%PDF-corrupt'))).status, 'invalid_pdf');
  const bytes = await fixture(); const first = await extractPdfMetadata(bytes); first.title = 'changed';
  assert.equal((await extractPdfMetadata(bytes)).title, title);
});

let server, base;
const db = require('../src/db/database');
const model = require('../src/models/studentManuscriptModel');
const originalActive = model.assertActiveStudent;
before(async () => {
  process.env.JWT_SECRET = 'extraction-test';
  model.assertActiveStudent = async id => { if (id === 99) throw Object.assign(new Error('Inactive student'), { statusCode: 403 }); };
  const app = require('express')(); app.use('/api/manuscripts', require('../src/routes/manuscriptRoutes'));
  app.use((err, req, res, next) => res.status(err.statusCode || 400).json({ success: false, message: err.message }));
  server = app.listen(0); await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api/manuscripts/extract-metadata`;
});
after(async () => { model.assertActiveStudent = originalActive; await new Promise(resolve => server.close(resolve)); await db.end(); });
async function request({ role = 'student', id = 1, token = true, bytes, asyncJob = false } = {}) {
  const body = new FormData(); if (bytes) body.append('pdf', new Blob([bytes], { type: 'application/pdf' }), 'manuscript.pdf');
  return fetch(base, { method: 'POST', body, headers: { ...(asyncJob ? { Prefer: 'respond-async' } : {}), ...(token ? { Authorization: 'Bearer ' + require('jsonwebtoken').sign({ id, role, email: 'test@example.invalid' }, process.env.JWT_SECRET) } : {}) } });
}

test('async extraction responds with 202 and exposes results only to the active student who uploaded it', async () => {
  const response = await request({ bytes: await fixture(), asyncJob: true, id: 55 });
  assert.equal(response.status, 202); const { data } = await response.json();
  const read = (id = 55, role = 'student', path = data.jobId) => fetch(`${base}/jobs/${path}`, {
    headers: { Authorization: 'Bearer ' + require('jsonwebtoken').sign({ id, role, email: 'test@example.invalid' }, process.env.JWT_SECRET) },
  });
  assert.equal((await fetch(`${base}/jobs/${data.jobId}`)).status, 401);
  assert.equal((await read(56)).status, 404); assert.equal((await read(55, 'adviser')).status, 403);
  assert.equal((await read(99)).status, 403); assert.equal((await read(55, 'student', 'invalid')).status, 400);
  let result;
  for (let i = 0; i < 100; i++) {
    result = (await (await read()).json()).data; if (result.status !== 'processing') break;
    await new Promise(resolve => setTimeout(resolve, 30));
  }
  assert.equal(result.status, 'completed'); assert.equal(result.result.title, formattedTitle);
  assert.equal(result.result.formatting.title, 'title-case');
});
test('endpoint enforces authentication, student role, active account and upload validation', async () => {
  assert.equal((await request({ token: false })).status, 401);
  assert.equal((await request({ role: 'adviser' })).status, 403);
  assert.equal((await request({ id: 99 })).status, 403);
  assert.equal((await request()).status, 400);
  const response = await request({ bytes: await fixture() });
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.equal(data.title, formattedTitle); assert.equal(normalize(data.abstract), paragraph);
  assert.deepEqual(data.formatting, { title: 'title-case', abstract: 'deterministic' });
});
