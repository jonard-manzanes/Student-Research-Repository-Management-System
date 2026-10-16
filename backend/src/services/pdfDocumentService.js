const { createHash } = require('node:crypto');
const { failure } = require('./pdfTextService');
const cache = new Map();
const keys = new WeakMap();
let cacheBytes = 0;
const LIMIT = 32 * 1024 * 1024;
const hashPdf = buffer => createHash('sha256').update(buffer).digest('hex');
function validatePdf(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > 50 * 1024 * 1024 || buffer.subarray(0, 5).toString() !== '%PDF-') {
    throw failure('Please upload a valid, nonempty PDF of at most 50 MB.', 400);
  }
}
async function withPdfDocument(buffer, callback) {
  validatePdf(buffer);
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, useSystemFonts: true });
  try {
    const document = await task.promise;
    keys.set(document, hashPdf(buffer));
    return await callback(document);
  } finally { await task.destroy(); }
}
function drawingsFromOperators(list, OPS, Util) {
  let matrix = [1, 0, 0, 1, 0, 0]; const stack = [], regions = [];
  const box = (bounds, kind) => {
    const points = [[bounds[0], bounds[1]], [bounds[2], bounds[1]], [bounds[0], bounds[3]], [bounds[2], bounds[3]]].map(p => { Util.applyTransform(p, matrix); return p; });
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    regions.push({ kind, x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) });
  };
  for (let i = 0; i < list.fnArray.length; i++) {
    const op = list.fnArray[i], args = list.argsArray[i];
    if (op === OPS.save) stack.push([...matrix]);
    else if (op === OPS.restore) matrix = stack.pop() || [1, 0, 0, 1, 0, 0];
    else if (op === OPS.transform) matrix = Util.transform(matrix, args);
    else if ([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject].includes(op)) box([0, 0, 1, 1], 'image');
    // PDF.js 6 constructPath carries its actual path bounds as the third argument.
    else if (op === OPS.constructPath && args[2]?.length === 4) box(args[2], 'drawing');
    else if (op === OPS.paintFormXObjectBegin) { stack.push([...matrix]); if (args[0]) matrix = Util.transform(matrix, args[0]); }
    else if (op === OPS.paintFormXObjectEnd) matrix = stack.pop() || [1, 0, 0, 1, 0, 0];
  }
  return regions;
}
async function readPdfPage(document, number, { drawings = false } = {}) {
  const key = keys.has(document) ? `${keys.get(document)}:${number}` : null;
  for (const [k, v] of cache) if (v.expires <= Date.now()) { cacheBytes -= v.bytes; cache.delete(k); }
  const saved = key && cache.get(key);
  if (saved && (!drawings || saved.data.drawingsAvailable)) return saved.data;
  const page = await document.getPage(number);
  try {
    const content = saved?.data.content || await page.getTextContent();
    const viewport = page.getViewport({ scale: 1 });
    const fonts = new Map(); let regions = [], drawingsAvailable = false;
    if (drawings) {
      try {
        const list = await page.getOperatorList();
        const { OPS, Util } = await import('pdfjs-dist/legacy/build/pdf.mjs');
        regions = drawingsFromOperators(list, OPS, Util); drawingsAvailable = true;
        for (const name of Object.keys(content.styles)) if (page.commonObjs.has(name)) {
          const font = page.commonObjs.get(name);
          fonts.set(name, { bold: font.bold, black: font.black });
        }
      } catch { /* Text-only analysis remains possible when graphics cannot be decoded. */ }
    }
    const data = { content, width: viewport.width, height: viewport.height, fonts, regions, drawingsAvailable };
    if (key) {
      const bytes = JSON.stringify({ content, regions }).length * 2;
      if (bytes < LIMIT) {
        if (cache.has(key)) { cacheBytes -= cache.get(key).bytes; cache.delete(key); }
        while (cacheBytes + bytes > LIMIT && cache.size) { const first = cache.keys().next().value; cacheBytes -= cache.get(first).bytes; cache.delete(first); }
        cache.set(key, { data, bytes, expires: Date.now() + 10 * 60 * 1000 }); cacheBytes += bytes;
      }
    }
    return data;
  } finally { page.cleanup(); }
}
module.exports = { withPdfDocument, readPdfPage, validatePdf, hashPdf, drawingsFromOperators };
