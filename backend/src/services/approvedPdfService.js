const { PDFDocument, StandardFonts, rgb, pushGraphicsState, popGraphicsState, concatTransformationMatrix } = require('pdf-lib');
const { createCanvas } = require('@napi-rs/canvas');
const qrcode = require('qrcode');
const { withPdfDocument, hashPdf } = require('./pdfDocumentService');
const storage = require('./r2Service');
const { download } = require('./pdfDownloadService');
const { Readable } = require('node:stream');
const { Worker } = require('node:worker_threads');
const path = require('node:path');
const fail = message => Object.assign(new Error(message), { statusCode: 422 });

// Raster analysis is used only for collision detection; source pages remain vector PDFs.
async function embed(buffer, url) {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  if (!doc.getPageCount()) throw fail('The manuscript has no pages.');
  const first = doc.getPages()[0];
  const width = 112, height = 126, margin = 18;
  let x, matrix;
  const y = margin;
  await withPdfDocument(buffer, async pdf => {
    const page = await pdf.getPage(1), viewport = page.getViewport({ scale: 2 });
    const view = page.getViewport({ scale: 1 });
    if (view.width < width + margin * 2 || view.height < height + margin * 2) throw fail('The front page is too small for a readable verification QR.');
    x = view.width - margin - width;
    const top = view.height - y - height;
    for (const annotation of await page.getAnnotations()) {
      if (!annotation.rect) continue;
      const rect = [...view.convertToViewportPoint(annotation.rect[0], annotation.rect[1]),
        ...view.convertToViewportPoint(annotation.rect[2], annotation.rect[3])];
      const left = Math.min(rect[0], rect[2]), right = Math.max(rect[0], rect[2]);
      const upper = Math.min(rect[1], rect[3]), lower = Math.max(rect[1], rect[3]);
      if (left < x + width + 3 && right > x - 3 && upper < top + height + 3 && lower > top - 3) {
        throw fail('The front-page bottom-right QR area contains an annotation or signature. Reserve a blank QR area before approval.');
      }
    }
    const origin = view.convertToPdfPoint(0, view.height);
    const horizontal = view.convertToPdfPoint(1, view.height), vertical = view.convertToPdfPoint(0, view.height - 1);
    matrix = [horizontal[0] - origin[0], horizontal[1] - origin[1], vertical[0] - origin[0], vertical[1] - origin[1], ...origin];
    const canvas = createCanvas((width + 6) * 2, (height + 6) * 2);
    const context = canvas.getContext('2d');
    await page.render({ canvasContext: context, viewport, transform: [1, 0, 0, 1, -(x - 3) * 2, -(view.height - y - height - 3) * 2], background: 'rgb(255,255,255)' }).promise;
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 0; i < pixels.length; i += 4) {
      if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 254) {
        throw fail('The front-page bottom-right QR area contains manuscript content. Reserve a blank 118 x 132 pt area, 15 pt from the bottom and right edges, then resubmit.');
      }
    }
  });
  const png = await qrcode.toBuffer(url, { type: 'png', errorCorrectionLevel: 'M', margin: 4, width: 672 });
  const image = await doc.embedPng(png), font = await doc.embedFont(StandardFonts.Helvetica);
  first.pushOperators(pushGraphicsState(), concatTransformationMatrix(...matrix));
  first.drawImage(image, { x, y: y + 14, width, height: width });
  const label = 'Scan to Verify Manuscript', size = 8;
  first.drawText(label, { x: x + (width - font.widthOfTextAtSize(label, size)) / 2, y: y + 2, size, font, color: rgb(0, 0, 0) });
  first.pushOperators(popGraphicsState());
  const result = Buffer.from(await doc.save());
  await withPdfDocument(result, async pdf => {
    if (pdf.numPages !== doc.getPageCount()) throw fail('Approved PDF validation failed.');
    await (await pdf.getPage(1)).getOperatorList();
  });
  return result;
}

async function create(version, url, identifier) {
  const source = await download({ fileUrl: version.file_url });
  const originalHash = hashPdf(source);
  if (version.document_sha256 && version.document_sha256 !== originalHash) throw fail('Original manuscript checksum mismatch. Approval was cancelled.');
  let buffer;
  try { buffer = await embedInWorker(source, url); }
  catch (error) {
    if (error.statusCode) throw error;
    throw fail('The manuscript PDF could not be safely processed. Upload a readable, unencrypted PDF before approval.');
  }
  const checksum = hashPdf(buffer);
  // Content-addressed immutable artifact: rollback/retry cannot overwrite an approved file.
  const key = `manuscripts/approved/${version.id}/${identifier}/${checksum}.pdf`;
  await storage.uploadObject(buffer, key, 'application/pdf', { abortSignal: AbortSignal.timeout(30000) });
  const stored = await download({ objectKey: key });
  if (hashPdf(stored) !== checksum) throw fail('Approved PDF storage verification failed. Approval was cancelled.');
  return { key, checksum, originalHash };
}

function embedInWorker(buffer, url) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'approvedPdfWorker.js'), { workerData: { buffer, url } });
    const deadline = setTimeout(() => {
      reject(fail('PDF preparation timed out. Please try approval again.'));
      void worker.terminate();
    }, 180000);
    worker.once('message', result => {
      clearTimeout(deadline);
      if (result.error) reject(Object.assign(new Error(result.error), { statusCode: result.statusCode }));
      else resolve(Buffer.from(result.buffer));
      void worker.terminate();
    });
    worker.once('error', error => { clearTimeout(deadline); reject(error); });
    worker.once('exit', () => { clearTimeout(deadline); reject(fail('PDF preparation stopped before completion. Please retry.')); });
  });
}

// Call after existing endpoint resource authorization, before ETag or file access.
async function select(version) {
  const db = require('../db/database');
  const [rows] = await db.execute(`SELECT q.verified_pdf_object_key, q.verified_pdf_sha256
    FROM manuscript_verifications q JOIN manuscript_versions v ON v.id=q.manuscript_version_id
    JOIN manuscripts m ON m.id=v.manuscript_id
    WHERE v.id=? AND v.status='approved' AND m.status IN ('approved','archived')
      AND m.source_type='student_submission'`, [version.id]);
  if (!rows[0]?.verified_pdf_object_key) return version;
  if (!rows[0].verified_pdf_sha256) throw fail('The approved PDF checksum is missing. Please contact the repository administrator.');
  return { ...version, file_url: storage.getPublicUrl(rows[0].verified_pdf_object_key), document_sha256: rows[0].verified_pdf_sha256, approvedPdf: true };
}

async function open(version) {
  if (!version.approvedPdf) return storage.getPdfObject(version.file_url);
  const buffer = await download({ fileUrl: version.file_url });
  if (hashPdf(buffer) !== version.document_sha256) throw fail('Approved PDF checksum mismatch. Download cancelled.');
  return { Body: Readable.from([buffer]), ContentLength: buffer.length, ContentType: 'application/pdf' };
}

module.exports = { embed, create, select, open };
