const { test } = require('node:test');
const assert = require('node:assert/strict');
const PDFDocument = require('pdfkit');
const { preprocessPdf, classifyPage, reconstruct } = require('../src/services/grammarPreprocessingService');
const { batches, findingsForBatch } = require('../src/services/grammarFindingService');
const { check } = require('../src/services/languageToolService');
const { withPdfDocument, readPdfPage } = require('../src/services/pdfDocumentService');
const prose = 'This are a genuine grammar error in a complete research sentence. The study evaluates student research workflows and preserves the original academic wording.';
const pdf = draw => new Promise(resolve => {
  const d = new PDFDocument({ autoFirstPage: false }); const chunks = [];
  d.on('data', c => chunks.push(c)); d.on('end', () => resolve(Buffer.concat(chunks))); draw(d); d.end();
});
test('real PDF justified, multiline, bold and italic prose stays checkable with source coordinates', async () => {
  const bytes = await pdf(d => {
    d.addPage(); d.fontSize(12).text(prose, 72, 120, { width: 450, align: 'justify', lineGap: 12 });
    d.font('Helvetica-Bold').text('This are ', 72, 280, { continued: true });
    d.font('Helvetica-Oblique').text('another genuine error ', { continued: true });
    d.font('Helvetica').text('in the research findings and conclusions.');
    d.text('The manu', 72, 380, { continued: true }); d.font('Helvetica-Bold').text('script', { continued: true });
    d.font('Helvetica').text(' preserves a word across an inline font change.');
  });
  const result = await preprocessPdf(bytes);
  assert(result.paragraphs.some(p => p.text === prose));
  assert(result.paragraphs.some(p => p.text.includes('another genuine error')));
  assert(result.paragraphs.some(p => p.text.includes('The manuscript preserves')));
  const batch = batches(result.paragraphs)[0];
  const offset = batch.text.indexOf('are');
  const match = { offset, length: 3, message: 'Use is.', replacements: [{ value: 'is' }], rule: { id: 'SUBJECT_VERB', category: { id: 'GRAMMAR' } } };
  const findings = findingsForBatch(batch, [match, match]);
  assert.equal(findings.length, 1); assert.equal(findings[0].page, 1); assert.equal(findings[0].original, 'are');
  assert(findings[0].locations.every(l => Number.isFinite(l.x) && l.fontName && Number.isInteger(l.sourceStart)));
});
test('bordered and borderless tables across pages are excluded without losing neighboring paragraphs', async () => {
  const result = await preprocessPdf(await pdf(d => {
    for (let page = 0; page < 2; page++) {
      d.addPage(); d.fontSize(12).text(prose, 72, 100, { width: 450 });
      for (let i = 0; i < 4; i++) { const y = 250 + i * 24; d.text('Row ' + i, 72, y); d.text('Item ' + i, 240, y); d.text('12', 400, y); if (!page) d.rect(65, y - 2, 420, 24).stroke(); }
      d.text(prose, 72, 440, { width: 450 });
    }
  }));
  assert(result.skipped.filter(s => s.reason === 'table-alignment').length >= 8);
  assert(result.paragraphs.every(p => !p.text.includes('Row ')));
  assert(result.paragraphs.filter(p => p.text.includes('This are')).length >= 4);
});
test('drawings, chart labels, equations, code and references are skipped; inline citations remain prose', async () => {
  const result = await preprocessPdf(await pdf(d => {
    d.addPage(); d.fontSize(12).text(prose + ' Evidence from Smith (2020) supports the observations.', 72, 80, { width: 450 });
    d.rect(65, 260, 200, 100).stroke(); d.text('Process input', 90, 290);
    d.text('x = y + 2', 72, 400); d.text('const value = compute(input);', 72, 440);
    d.text('Figure 1. System Architecture', 72, 480);
    d.text('Figure 2. This figure shows the complete research workflow used during evaluation.', 72, 530, { width: 460 });
    d.font('Helvetica-Bold').text('REFERENCES', 72, 620); d.font('Helvetica').text('Smith, J. (2020). An academic reference entry.', 72, 650);
  }));
  for (const reason of ['diagram-chart-label', 'equation', 'source-code', 'caption-label', 'references']) assert(result.skipped.some(s => s.reason === reason), reason);
  assert(result.paragraphs.some(p => p.text.includes('Smith (2020)')));
  assert(result.paragraphs.some(p => p.text.includes('This figure shows')));
});
test('repeated headers and page numbers do not enter grammar text; long manuscripts yield progress', async () => {
  const bytes = await pdf(d => { for (let p = 1; p <= 400; p++) { d.addPage(); d.fontSize(10).text('Research repository report', 72, 30); d.text(String(p), 300, 40); d.fontSize(12).text(prose, 72, 160, { width: 450 }); } });
  let progress = 0; const result = await preprocessPdf(bytes, p => { progress = p.extractedPages; });
  assert.equal(progress, 400); assert.equal(result.totalPages, 400);
  assert(result.skipped.some(s => s.reason === 'repeated-header-footer'));
  assert(result.paragraphs.every(p => !p.text.includes('repository report')));
  assert(batches(result.paragraphs).every(b => b.text.length <= 8000));
});
test('paragraphs spanning pages retain the page of each actual finding', async () => {
  const result = await preprocessPdf(await pdf(d => {
    d.addPage(); d.fontSize(12).text('This research investigates document workflows and', 72, 660);
    d.addPage(); d.text('there are a error in the reported research findings.', 72, 100);
  }));
  assert.equal(result.paragraphs.length, 1);
  const batch = batches(result.paragraphs)[0];
  const f = findingsForBatch(batch, [{ offset: batch.text.indexOf('a error'), length: 7, message: 'Use an.', replacements: [], rule: { id: 'ARTICLE' } }])[0];
  assert.equal(f.page, 2); assert.equal(f.correction, null); assert.equal(f.explanation, 'Use an.');
});
test('two-column paragraphs are not concatenated across columns', async () => {
  const result = await preprocessPdf(await pdf(d => {
    d.addPage(); d.fontSize(12).text(prose, 50, 100, { width: 220 });
    d.text('The second column describes a separate research investigation with independent sentences and distinct findings.', 330, 100, { width: 220 });
  }));
  assert(result.paragraphs.some(p => p.text === prose));
  assert(result.paragraphs.some(p => p.text.startsWith('The second column')));
  assert(result.paragraphs.every(p => !(p.text.includes('This are') && p.text.includes('second column'))));
});
test('normal prose beside table cells at the same baselines is not excluded', async () => {
  const result = await preprocessPdf(await pdf(d => {
    d.addPage(); d.fontSize(12).text(prose, 330, 100, { width: 220 });
    for (let i = 0; i < 4; i++) { d.text('Row ' + i, 50, 100 + i * 13.872); d.text('Value ' + i, 160, 100 + i * 13.872); }
  }));
  assert(result.skipped.some(s => s.reason === 'table-alignment'));
  assert(result.paragraphs.some(p => p.text === prose));
});
test('uncertain short cell labels never become a fabricated sentence', async () => {
  const result = await preprocessPdf(await pdf(d => {
    d.addPage(); d.fontSize(12).text('First cell', 72, 100); d.text('Other cell', 250, 100);
    d.text('Contains some words.', 72, 116); d.text('More fragmented words.', 250, 116);
  }));
  assert.equal(result.paragraphs.length, 0);
  assert(result.skipped.every(s => s.reason === 'uncertain-cell-label-fragments'));
});
test('shared Phase 1 reader reuses cached page data and safely rejects bad PDFs', async () => {
  const bytes = await pdf(d => { d.addPage(); d.text(prose); }); let first;
  await withPdfDocument(bytes, async d => { first = await readPdfPage(d, 1, { drawings: true }); });
  await withPdfDocument(bytes, async d => { assert.equal(await readPdfPage(d, 1, { drawings: true }), first); });
  await assert.rejects(preprocessPdf(Buffer.from('bad')), { statusCode: 400 });
});
test('images, chart labels and multiline captions preserve prose beside figures', async () => {
  const result = await preprocessPdf(await pdf(d => {
    d.addPage();
    d.image(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1kAAAAASUVORK5CYII=', 'base64'), 72, 100, { width: 180, height: 120 });
    d.fontSize(12).text('Image label', 100, 150);
    d.text(prose, 320, 100, { width: 220 });
    d.moveTo(72, 300).lineTo(72, 430).lineTo(250, 430).stroke();
    d.text('Sample A', 100, 340);
    d.text('Figure 3. This figure illustrates the complete research process and', 72, 480);
    d.text('shows the relationships between the original academic components.', 72, 496);
  }));
  assert(result.skipped.some(s => s.reason === 'image-label'));
  assert(result.skipped.some(s => s.reason === 'diagram-chart-label'));
  assert(result.paragraphs.some(p => p.text === prose));
  assert(result.paragraphs.some(p => p.text.includes('Figure 3.') && p.text.includes('relationships between')));
});
test('LanguageTool transport sends text only, bounds requests, and handles offline failures', async () => {
  const previous = process.env.LANGUAGETOOL_URL; process.env.LANGUAGETOOL_URL = 'http://localhost:8081';
  try {
    const result = await check(prose, async (url, options) => {
      assert.equal(String(url), 'http://localhost:8081/v2/check');
      assert.equal(new URLSearchParams(options.body).get('text'), prose); assert(options.signal instanceof AbortSignal);
      return { ok: true, json: async () => ({ matches: [], software: { version: '6.6' } }) };
    });
    assert.equal(result.version, '6.6');
    let attempts = 0;
    await assert.rejects(check(prose, async () => { attempts++; throw new Error('offline'); }), { statusCode: 503 }); assert.equal(attempts, 2);
    await assert.rejects(check(prose, async () => ({ ok: true, json: async () => ({ matches: [], warnings: { incompleteResults: true } }) })), { statusCode: 502 });
  } finally { if (previous === undefined) delete process.env.LANGUAGETOOL_URL; else process.env.LANGUAGETOOL_URL = previous; }
});
