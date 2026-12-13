const { createHash } = require('node:crypto');
const cache = new Map();
const MAX_BYTES = 50 * 1024 * 1024;
function failure(message, statusCode = 422) { return Object.assign(new Error(message), { statusCode }); }

function summaryPages(count) {
  if (count <= 12) return Array.from({ length: count }, (_, index) => index + 1);
  // Sample opening metadata, the research body, and the ending results/conclusions.
  return [...new Set([1, 2, 3, 4, ...[.2, .4, .6, .8].map(fraction => Math.round(count * fraction)), count - 3, count - 2, count - 1, count])].sort((a, b) => a - b);
}

function pageExcerpt(text, limit) {
  if (text.length <= limit) return text;
  const opening = Math.floor((limit - 5) * .6);
  return text.slice(0, opening) + ' ... ' + text.slice(-(limit - 5 - opening));
}

async function extractPdfText(buffer, { purpose = 'keywords' } = {}) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > MAX_BYTES || buffer.subarray(0, 5).toString() !== '%PDF-') {
    throw failure('Please upload a valid, nonempty PDF of at most 50 MB.', 400);
  }
  const key = createHash('sha256').update(buffer).digest('hex');
  const now = Date.now();
  for (const [hash, entry] of cache) if (entry.expires <= now) cache.delete(hash);
  const record = cache.get(key) || { texts: new Map(), pages: new Map(), numPages: null, expires: now + 10 * 60 * 1000 };
  if (record.texts.has(purpose)) return record.texts.get(purpose);
  let task, document;
  async function loadDocument() {
    if (!document) {
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      task = getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, useSystemFonts: true });
      document = await task.promise;
      record.numPages = document.numPages;
    }
    return document;
  }
  try {
    if (record.numPages === null) await loadDocument();
    if (purpose === 'manuscript_analysis') {
      const extracted = [];
      for (let page = 1; page <= record.numPages; page++) {
        if (!record.pages.has(page) || typeof record.pages.get(page).full !== 'string') {
          const content = await (await (await loadDocument()).getPage(page)).getTextContent();
          const pageText = content.items.map(item => (item.str || '') + (item.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
          record.pages.set(page, { opening: pageText.slice(0, 16000), excerpt: pageExcerpt(pageText, 16000), full: pageText });
        }
        extracted.push({ page: page, text: record.pages.get(page).full ?? record.pages.get(page).excerpt });
      }
      if (!cache.has(key) && cache.size >= 10) cache.delete(cache.keys().next().value);
      record.texts.set(purpose, extracted);
      cache.set(key, record);
      if (extracted.every(page => !page.text)) throw failure('No selectable text was found in this PDF. Scanned pages require OCR, which is not configured for this manuscript.', 422);
      return extracted;
    }

    let text = '';
    const pages = purpose === 'summary' ? summaryPages(record.numPages) : Array.from({ length: Math.min(record.numPages, 20) }, (_, index) => index + 1);
    for (const page of pages) {
      if (purpose !== 'summary' && text.length >= 16000) break;
      if (!record.pages.has(page)) {
        const content = await (await (await loadDocument()).getPage(page)).getTextContent();
        const pageText = content.items.map(item => item.str || '').join(' ').replace(/\s+/g, ' ').trim();
        // Bound the shared page cache while retaining both ends of unusually long pages.
        record.pages.set(page, { opening: pageText.slice(0, 16000), excerpt: pageExcerpt(pageText, 16000) });
      }
      const pageText = record.pages.get(page)[purpose === 'summary' ? 'excerpt' : 'opening'];
      text += (purpose === 'summary' ? pageExcerpt(pageText, Math.floor(15900 / pages.length)) : pageText) + '\n';
    }
    text = text.replace(/\s+/g, ' ').trim().slice(0, 16000);
    if (!cache.has(key) && cache.size >= 100) cache.delete(cache.keys().next().value);
    record.texts.set(purpose, text);
    cache.set(key, record);
    return text;
  } catch (error) {
    if (error.statusCode) throw error;
    throw failure('The PDF could not be read. Upload an unencrypted, valid manuscript PDF.');
  } finally { await task?.destroy(); }
}
module.exports = { extractPdfText, failure, summaryPages };
