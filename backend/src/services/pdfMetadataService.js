const { createHash } = require('node:crypto');
const { failure } = require('./pdfTextService');
const { formatAbstractParagraphs } = require('../utils/abstractParagraphs');
const { withPdfDocument, readPdfPage } = require('./pdfDocumentService');
const cache = new Map();
const normalize = value => value.replace(/\s+/gu, ' ').trim();
const abstractHeading = /^(?:\d+[.)]?\s+)?abstract\s*[:.]?$/i;
const sectionName = /^(?:(?:chapter|section)\s+[\divxlc]+\b.*|(?:\d+(?:\.\d+)*[.)]?\s+)?(?:introduction|background(?: of the study)?|acknowledg(?:e)?ments?|dedication|table of contents|contents|list of (?:figures|tables)|methodology|methods|literature review|references|keywords?|key words)\b)/i;
const excludedTitle = /\b(?:bachelor|master of|doctor of|degree|submitted|presented|fulfillment|fulfilment|adviser|advisor|researchers?|authors?|copyright)\b|^(?:by\b|abstract\b|thesis$|dissertation$|capstone project$|research paper$|republic of|school year|academic year|\d{4}|(?:january|february|march|april|may|june|july|august|september|october|november|december)\b)/i;
function institution(text) {
  return /\b(?:university|college|department|faculty|campus)\b/i.test(text) &&
    !/\b(?:system|analysis|study|assessment|evaluation|development|design|impact|effect|implementation|management)\b/i.test(text);
}

function authorCandidates(pages) {
  const excluded = /^(?:abstract|table of contents|contents|keywords?|chapter|submitted|presented|a thesis|a dissertation|research paper|eastern visayas state|republic of|province of|city of|department of|college of|school of|university|faculty|adviser|advisor|in partial|in fulfillment|for the degree|date|year)$/i;
  const names = [];
  for (const [, lines] of [...pages].slice(0, 3)) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const label = /^(?:by|author(?:s)?|researchers?|submitted by|presented by)\s*:?\s*(.*)$/i.exec(line.text);
      if (label) {
        if (label[1].trim()) names.push(label[1].trim());
        for (let j = i + 1; j < Math.min(lines.length, i + 8); j++) {
          const candidate = lines[j].text.replace(/^[•·,\s]+|[,\s]+$/gu, '').trim();
          if (!candidate || excluded.test(candidate) || sectionName.test(candidate) || candidate.length > 100) continue;
          if (/^[A-Z][A-Za-z' -]*(?:[A-Z]\.)?(?:\s+[A-Z][A-Za-z' -]*){1,4}$/.test(candidate) ||
            /^[A-Z][a-z]+(?:\s+[A-Z][a-z.'-]+){1,4}$/.test(candidate)) names.push(candidate);
          if (/^(?:adviser|advisor|in partial|submitted|presented|school year|academic year)\b/i.test(candidate)) break;
        }
      }
    }
  }
  return [...new Set(names.map(normalize).filter(name =>
    name.split(/\s+/).length >= 2 && name.length <= 100 &&
    !institution(name) && !excluded.test(name) && !/^(?:mr|ms|mrs)\s/i.test(name) ||
    false))].slice(0, 20);
}

// Group PDF text fragments by baseline; keep evidence and typography together.
function layout(content, width, height, fonts = new Map()) {
  const rows = [];
  for (const item of content.items) {
    if (!item.str?.trim()) continue;
    const x = item.transform[4], y = item.transform[5];
    const size = Math.hypot(item.transform[2], item.transform[3]) || item.height || 12;
    let row = rows.find(line => Math.abs(line.y - y) < Math.max(2, size * .25));
    if (!row) { row = { y, parts: [] }; rows.push(row); }
    row.parts.push({ text: item.str, x, end: x + item.width, size,
      bold: Boolean(fonts.get(item.fontName)?.bold || fonts.get(item.fontName)?.black) ||
        /bold|black|heavy/i.test(item.fontName + ' ' + (content.styles[item.fontName]?.fontFamily || '')) });
  }
  return rows.sort((a, b) => b.y - a.y).map(row => {
    row.parts.sort((a, b) => a.x - b.x);
    const x = row.parts[0].x, end = Math.max(...row.parts.map(p => p.end));
    return { text: normalize(row.parts.map(p => p.text).join(' ')), y: row.y, x, end,
      size: Math.max(...row.parts.map(p => p.size)), bold: row.parts.some(p => p.bold),
      centered: Math.abs((x + end) / 2 - width / 2) < width * .09,
      margin: row.y < height * .06 || row.y > height * .96 };
  });
}
function isToc(lines) {
  return lines.some(l => /^(?:table of )?contents$/i.test(l.text)) ||
    lines.filter(l => /\.{3,}\s*(?:\d+|[ivxlc]+)$/i.test(l.text)).length >= 2;
}
function heading(line, bodySize) {
  return line.text.length < 130 && (sectionName.test(line.text) ||
    (line.text.split(/\s+/).length <= 10 && (line.bold || line.size > bodySize * 1.2 || /^[A-Z][A-Z\s-]{4,}$/.test(line.text))));
}
function titleCandidate(pages) {
  const candidates = [];
  for (const [page, lines] of pages) {
    if (isToc(lines)) continue;
    const sizes = lines.map(l => l.size).sort((a, b) => a - b);
    const typical = sizes[Math.floor(sizes.length / 2)] || 12;
    for (let i = 0; i < lines.length; i++) {
      const first = lines[i];
      // The cover's submission/author block is below the title, never a title candidate.
      if (/^(?:by\b|submitted\b|presented\b|in (?:partial )?fulfil)/i.test(first.text)) break;
      if (first.margin || excludedTitle.test(first.text) || institution(first.text) || sectionName.test(first.text) || first.text.length < 8) continue;
      if (!first.centered && first.size < typical * 1.2 && !first.bold) continue;
      const group = [first];
      for (let j = i + 1; j < Math.min(lines.length, i + 6); j++) {
        const next = lines[j], previous = group.at(-1);
        if (excludedTitle.test(next.text) || sectionName.test(next.text) || next.margin ||
          (institution(next.text) && !/\b(?:for|at|in|of|the)\s*$/i.test(previous.text)) ||
          Math.abs(next.size - first.size) > 1.5 || previous.y - next.y > first.size * 2.2 ||
          (first.centered && !next.centered)) break;
        group.push(next);
      }
      const text = normalize(group.map(l => l.text).join(' '));
      const words = text.split(' ').length;
      if (words < 5 || words > 65 || text.length > 500 || /\.{3,}|\b(?:19|20)\d{2}\b/.test(text)) continue;
      const capitalized = text.split(' ').filter(word => /^[A-Z\d]/.test(word)).length / words;
      if (/[.!?]$/.test(text) || (!first.bold && first.size < typical * 1.15 && capitalized < .65)) continue;
      const score = .4 + (first.centered ? .18 : 0) + (first.size > typical * 1.15 ? .12 : 0) +
        (first.bold ? .08 : 0) + (page <= 2 ? .12 : 0) + (group.length > 1 ? .05 : 0);
      if (score >= .7) candidates.push({ text, page, score: Math.min(.95, score) });
    }
  }
  candidates.sort((a, b) => b.score - a.score || a.page - b.page || b.text.length - a.text.length);
  return candidates[0];
}

async function analyzeDocument(document) {
  const pages = new Map();
  let textFound = false;
  async function read(page, retain = true) {
    if (pages.has(page)) return pages.get(page);
    const { content, width, height, fonts } = await readPdfPage(document, page, { drawings: page <= 10 });
    if (content.items.some(i => i.str?.trim())) textFound = true;
    const lines = layout(content, width, height, fonts);
    if (retain) pages.set(page, lines);
    return lines;
  }
  for (let p = 1; p <= Math.min(10, document.numPages); p++) await read(p);
  const title = titleCandidate(pages);
  const warnings = [];
  const bookmarks = [];
  async function walk(items) {
    for (const item of items || []) {
      if (abstractHeading.test(normalize(item.title || ''))) {
        try {
          const dest = typeof item.dest === 'string' ? await document.getDestination(item.dest) : item.dest;
          if (dest?.length) {
            const page = typeof dest[0] === 'number' ? dest[0] + 1 : (await document.getPageIndex(dest[0])) + 1;
            const mode = dest[1]?.name;
            const y = mode === 'XYZ' ? dest[3] : mode === 'FitH' ? dest[2] : null;
            if (page >= 1 && page <= document.numPages) bookmarks.push({ page, y });
          }
        } catch { warnings.push('An abstract bookmark could not be resolved.'); }
      }
      await walk(item.items);
    }
  }
  try { await walk(await document.getOutline()); } catch { warnings.push('PDF bookmarks could not be read; searched text instead.'); }

  async function collect(page, lines, index, method) {
    if (isToc(lines)) return null;
    const start = lines[index];
    const abstractLines = [], evidence = [];
    let confirmedEnd = false;
    const bodySize = lines[index + 1]?.size || start.size;
    for (let p = page; p <= document.numPages; p++) {
      const current = p === page ? lines : await read(p, false);
      if (p !== page && isToc(current)) { confirmedEnd = true; break; }
      for (const line of current.slice(p === page ? index + 1 : 0)) {
        if (line.margin || /^(?:\d+|[ivxlc]+)$/i.test(line.text) || abstractHeading.test(line.text)) continue;
        if (heading(line, bodySize)) { confirmedEnd = true; break; }
        abstractLines.push({ ...line, page: p }); evidence.push(line.text);
      }
      if (confirmedEnd || p === document.numPages) break;
      // Bound pathological sections; never return a silently truncated abstract.
      if (evidence.join(' ').length > 20000 || p - page >= 9) return null;
    }
    const text = formatAbstractParagraphs(abstractLines);
    if ((!confirmedEnd && page !== document.numPages) || text.length < 120 || text.length > 20000 ||
      text.split(/\s+/).length < 25 || !normalize(evidence.join(' ')).includes(normalize(text))) return null;
    return { text, page, confidence: method === 'bookmark' ? .97 : .9, method };
  }
  async function find(page, method, supplied, bookmarkY) {
    const lines = supplied || await read(page, page <= 10);
    if (isToc(lines)) return null;
    for (let i = 0; i < lines.length; i++) {
      if (abstractHeading.test(lines[i].text)) {
        const result = await collect(page, lines, i, method);
        if (result) return result;
      }
      // Inline labels are accepted only with body-length prose and a confirmed boundary.
      const match = /^abstract\s*[:—–-]\s*(\S.*)$/i.exec(lines[i].text);
      if (match) {
        const split = [...lines.slice(0, i), { ...lines[i], text: 'ABSTRACT' }, { ...lines[i], text: match[1] }, ...lines.slice(i + 1)];
        const result = await collect(page, split, i, 'text-pattern');
        if (result) return { ...result, confidence: .8 };
      }
    }
    if (method === 'bookmark') {
      // A real outline destination can identify an unlabelled abstract. Require
      // recognizable prose and a verified boundary; never treat a TOC row as prose.
      const i = lines.findIndex(line => !line.margin && (bookmarkY == null || line.y <= bookmarkY + 2) &&
        /^(?:this (?:study|research|paper)|the (?:study|research)|in this study|we (?:investigated|examined|propose))\b/i.test(line.text));
      if (i >= 0) {
        const split = [...lines.slice(0, i), { ...lines[i], text: 'ABSTRACT' }, ...lines.slice(i)];
        const result = await collect(page, split, i, method);
        if (result) return { ...result, confidence: .85 };
      }
    }
    return null;
  }
  let abstract;
  for (const { page, y } of bookmarks) { abstract = await find(page, 'bookmark', undefined, y); if (abstract) break; }
  if (!abstract) for (let p = 1; p <= Math.min(10, document.numPages); p++) {
    abstract = await find(p, 'heading-layout'); if (abstract) break;
  }
  // Later pages are read once, discarded immediately unless they contain a candidate.
  if (!abstract) for (let p = 11; p <= document.numPages; p++) {
    if (bookmarks.some(bookmark => bookmark.page === p)) continue;
    const { content, width, height } = await readPdfPage(document, p);
    if (content.items.some(i => i.str?.trim())) textFound = true;
    if (!/\babstract\b/i.test(content.items.map(i => i.str || '').join(' '))) continue;
    abstract = await find(p, 'heading-layout', layout(content, width, height));
    if (abstract) break;
  }
  if (!title) warnings.push('No reliable research title found. Enter the title manually.');
  if (!abstract) warnings.push('No reliable original abstract found. Enter the abstract manually.');
  if (!textFound) warnings.push('No extractable text found. This may be a scanned PDF; enter metadata manually. OCR is not supported.');
  const authors = authorCandidates(pages);
  const coverText = [...pages].slice(0, 3).map(([, lines]) => lines.map(line => line.text).join('\n')).join('\n');
  return { status: !textFound ? 'no_text' : title && abstract ? 'complete' : title || abstract ? 'partial' : 'not_found',
    title: title?.text || null, abstract: abstract?.text || null, titlePage: title?.page || null,
    abstractPage: abstract?.page || null, titleConfidence: title?.score || 0,
    abstractConfidence: abstract?.confidence || 0,
    extractionMethod: { title: title ? 'font-layout' : null, abstract: abstract?.method || null, authors: authors.length ? 'cover-layout' : null },
    warnings, authors, coverText };
}

async function extractPdfMetadata(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > 50 * 1024 * 1024 || buffer.subarray(0, 5).toString() !== '%PDF-') {
    throw failure('Please upload a valid, nonempty PDF of at most 50 MB.', 400);
  }
  const key = createHash('sha256').update(buffer).digest('hex');
  for (const [hash, entry] of cache) if (entry.expires <= Date.now()) cache.delete(hash);
  if (cache.has(key)) return structuredClone(cache.get(key).result);

  try {
    const result = await withPdfDocument(buffer, analyzeDocument);
    if (cache.size >= 50) cache.delete(cache.keys().next().value);
    cache.set(key, { result, expires: Date.now() + 10 * 60 * 1000 });
    return structuredClone(result);
  } catch {
    return { status: 'invalid_pdf', title: null, abstract: null, titlePage: null, abstractPage: null,
      titleConfidence: 0, abstractConfidence: 0, extractionMethod: { title: null, abstract: null, authors: null },
      warnings: ['The PDF could not be read. Upload a valid, unencrypted PDF or enter metadata manually.'], authors: [], coverText: null };
  }
}
module.exports = { extractPdfMetadata, analyzeDocument, layout, normalize };
