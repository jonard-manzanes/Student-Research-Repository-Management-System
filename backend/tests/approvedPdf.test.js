const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { PDFDocument, PDFName, degrees, rgb } = require('pdf-lib');
const { createCanvas } = require('@napi-rs/canvas');
const decode = require('jsqr');
const service = require('../src/services/approvedPdfService');
const storage = require('../src/services/r2Service');
const { withPdfDocument, hashPdf } = require('../src/services/pdfDocumentService');
const db = require('../src/db/database');
after(() => db.end());
const url = 'https://repository.example/verify?code=82668391-d4ea-47f8-a8fc-8f6dbe177221';
async function fixture(rotation = 0, occupied = false) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  page.drawText('Original manuscript title', { x: 60, y: 700, size: 18 });
  if (occupied) page.drawRectangle({ x: 490, y: 40, width: 50, height: 30, color: rgb(0, 0, 0) });
  page.setRotation(degrees(rotation));
  doc.addPage([420, 595]).drawText('Second page unchanged', { x: 30, y: 500 });
  return Buffer.from(await doc.save());
}
test('QR decodes from the rendered PDF; original pages, sizes, text and bytes survive', async () => {
  const source = await fixture(), originalHash = hashPdf(source);
  const output = await service.embed(source, url);
  assert.equal(hashPdf(source), originalHash);
  assert.notEqual(hashPdf(output), originalHash);
  const before = await PDFDocument.load(source), after = await PDFDocument.load(output);
  assert.deepEqual(after.getPages().map(p => p.getSize()), before.getPages().map(p => p.getSize()));
  await withPdfDocument(output, async doc => {
    assert.equal(doc.numPages, 2);
    const page = await doc.getPage(1), viewport = page.getViewport({ scale: 2 });
    const text = (await page.getTextContent()).items.map(i => i.str).join(' ');
    assert.match(text, /Original manuscript title/);
    assert.match(text, /Scan to Verify Manuscript/);
    const canvas = createCanvas(viewport.width, viewport.height), context = canvas.getContext('2d');
    await page.render({ canvasContext: context, viewport }).promise;
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    assert.equal(decode(new Uint8ClampedArray(pixels.data), canvas.width, canvas.height)?.data, url);
    const second = await doc.getPage(2);
    assert.match((await second.getTextContent()).items.map(i => i.str).join(' '), /Second page unchanged/);
  });
});
test('occupied front-page QR area fails safely', async () => {
  await assert.rejects(service.embed(await fixture(0, true), url), /contains manuscript content/);
});
test('transparent annotation and signature areas cannot be covered', async () => {
  const doc = await PDFDocument.create(), page = doc.addPage([612, 792]);
  const annotation = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [490, 30, 550, 70], Border: [0, 0, 0] }));
  page.node.set(PDFName.of('Annots'), doc.context.obj([annotation]));
  await assert.rejects(service.embed(Buffer.from(await doc.save()), url), /annotation or signature/);
});
test('offset crop boxes preserve page geometry and keep QR inside the visible front page', async () => {
  const doc = await PDFDocument.create(), page = doc.addPage([700, 900]);
  page.setCropBox(40, 70, 612, 792);
  const output = await service.embed(Buffer.from(await doc.save()), url);
  const approved = await PDFDocument.load(output);
  assert.deepEqual(approved.getPages()[0].getCropBox(), page.getCropBox());
  await withPdfDocument(output, async pdf => {
    const first = await pdf.getPage(1), viewport = first.getViewport({ scale: 2 });
    const canvas = createCanvas(viewport.width, viewport.height), context = canvas.getContext('2d');
    await first.render({ canvasContext: context, viewport }).promise;
    const pixels = context.getImageData(canvas.width - 280, canvas.height - 300, 280, 300);
    assert.equal(decode(new Uint8ClampedArray(pixels.data), 280, 300)?.data, url);
  });
});
test('rotated front pages get a readable QR in the visual bottom-right corner', async () => {
  for (const rotation of [90, 180, 270]) {
    const sourceDoc = await PDFDocument.create();
    sourceDoc.addPage([612, 792]).setRotation(degrees(rotation));
    const result = await service.embed(Buffer.from(await sourceDoc.save()), url);
    await withPdfDocument(result, async doc => {
      const page = await doc.getPage(1), viewport = page.getViewport({ scale: 2 });
      const canvas = createCanvas(viewport.width, viewport.height), context = canvas.getContext('2d');
      await page.render({ canvasContext: context, viewport }).promise;
      const pixels = context.getImageData(canvas.width - 280, canvas.height - 300, 280, 300);
      assert.equal(decode(new Uint8ClampedArray(pixels.data), 280, 300)?.data, url);
    });
  }
});
test('invalid PDFs cannot produce approved files', async () => {
  await assert.rejects(service.embed(Buffer.from('%PDF-broken'), url));
});
test('approved artifact creation preserves source checksum and verifies uploaded bytes', async () => {
  const source = await fixture(), original = { ...storage }; let saved;
  try {
    storage.getPdfObject = async () => ({ Body: Readable.from([source]) });
    storage.uploadObject = async buffer => { saved = buffer; };
    storage.getObjectByKey = async () => ({ Body: Readable.from([saved]) });
    const result = await service.create({ id: 1, file_url: 'original', document_sha256: hashPdf(source) }, url, 'identifier');
    assert.equal(result.originalHash, hashPdf(source));
    assert.equal(result.checksum, hashPdf(saved));
    assert.match(result.key, /^manuscripts\/approved\/1\/identifier\//);
    storage.getObjectByKey = async () => ({ Body: Readable.from([Buffer.from('incomplete')]) });
    await assert.rejects(service.create({ id: 1, file_url: 'original' }, url, 'identifier'), /storage verification failed/);
    await assert.rejects(service.create({ id: 1, file_url: 'original', document_sha256: 'wrong' }, url, 'identifier'), /Original manuscript checksum mismatch/);
    storage.uploadObject = async () => { throw new Error('Storage unavailable'); };
    await assert.rejects(service.create({ id: 1, file_url: 'original' }, url, 'identifier'), /Storage unavailable/);
  } finally { Object.assign(storage, original); }
});
test('approved delivery selects separate artifact and rejects incomplete bytes before streaming', async () => {
  const execute = db.execute, original = { ...storage }, source = await fixture();
  try {
    db.execute = async () => [[{ verified_pdf_object_key: 'approved.pdf', verified_pdf_sha256: hashPdf(source) }]];
    storage.getPublicUrl = key => 'https://private.invalid/' + key;
    const version = await service.select({ id: 1, file_url: 'original.pdf' });
    assert.equal(version.file_url, 'https://private.invalid/approved.pdf');
    storage.getPdfObject = async () => ({ Body: Readable.from([source]) });
    const object = await service.open(version); const chunks = [];
    for await (const chunk of object.Body) chunks.push(chunk);
    assert.deepEqual(Buffer.concat(chunks), source);
    storage.getPdfObject = async () => ({ Body: Readable.from([source.subarray(0, 50)]) });
    await assert.rejects(service.open(version), /checksum mismatch/);
    db.execute = async () => [[]];
    assert.deepEqual(await service.select({ id: 2, file_url: 'draft.pdf' }), { id: 2, file_url: 'draft.pdf' });
  } finally { db.execute = execute; Object.assign(storage, original); }
});
