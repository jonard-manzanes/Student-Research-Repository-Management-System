const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const PDFDocument = require('pdfkit');
const { pdf } = require('../src/validators/historicalImportValidation');

function makePdf() {
  return new Promise(resolve => {
    const document = new PDFDocument(); const chunks = [];
    document.on('data', chunk => chunks.push(chunk));
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.text('Original historical manuscript'); document.end();
  });
}
function file(buffer) { return { buffer, originalname: 'manuscript.pdf', mimetype: 'application/pdf' }; }

test('valid historical original and evidence PDFs validate and return their hash after cleanup', async () => {
  const buffer = await makePdf();
  const hash = createHash('sha256').update(buffer).digest('hex');
  assert.equal(await pdf(file(buffer)), hash);
  assert.equal(await pdf({ ...file(buffer), originalname: 'approval.pdf' }), hash);
});

test('corrupt PDFs are rejected without masking the validation error during cleanup', async () => {
  await assert.rejects(pdf(file(Buffer.from('%PDF-corrupt'))), { statusCode: 400, message: 'The PDF is unreadable or encrypted.' });
  const buffer = await makePdf();
  assert.equal(await pdf(file(buffer)), createHash('sha256').update(buffer).digest('hex'));
});

test('missing PDFs, invalid types, invalid headers and oversized files are rejected', async () => {
  for (const input of [undefined, { ...file(Buffer.from('%PDF-')), mimetype: 'text/plain' },
    { ...file(Buffer.from('%PDF-')), originalname: 'file.txt' }, file(Buffer.from('invalid')),
    file(Buffer.alloc(50 * 1024 * 1024 + 1))]) {
    await assert.rejects(pdf(input), { statusCode: 400, message: 'Upload a valid PDF of at most 50 MB.' });
  }
});
