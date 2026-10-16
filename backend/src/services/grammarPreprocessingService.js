const { setImmediate: yieldTurn } = require('node:timers/promises');
const { withPdfDocument, readPdfPage } = require('./pdfDocumentService');
const { layout } = require('./pdfMetadataService');

const complete = text => /[.!?]["'”’)]?$/.test(text.trim()) && (text.match(/\p{L}+/gu) || []).length >= 6;
const overlaps = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
function pageRows(data, page) {
  let sourceOffset = 0;
  const items = data.content.items.filter(item => typeof item.str === 'string').map((item, index) => {
    const value = { ...item, index, sourceOffset, x: item.transform[4], y: item.transform[5], size: Math.hypot(item.transform[2], item.transform[3]) || item.height || 12 };
    sourceOffset += item.str.length + 1; return value;
  });
  return layout(data.content, data.width, data.height, data.fonts).map(row => {
    const parts = items.filter(item => item.str.trim() && Math.abs(item.y - row.y) < Math.max(2, item.size * .25)).sort((a, b) => a.x - b.x);
    const groups = [];
    for (const part of parts) {
      let group = groups.at(-1);
      if (!group || part.x - group.end > Math.max(20, part.size * 2)) {
        group = { parts: [], x: part.x, end: part.x + part.width }; groups.push(group);
      }
      group.parts.push(part); group.end = Math.max(group.end, part.x + part.width);
    }
    return { ...row, page, groups: groups.map(group => ({ ...group, text: group.parts.map(p => p.str).join(' ').replace(/\s+/gu, ' ').trim() })) };
  });
}
function classifyPage(data, page, repeated, referenceState) {
  if (data.skipReason) return { eligible: [], skipped: [{ page, reason: data.skipReason, confidence: .5, text: '' }] };
  const rows = pageRows(data, page), skipped = [], eligible = [];
  const tableRows = new Map();
  const captionStarts = new Set(), captionContinuations = new Set();
  for (let i = 0; i < rows.length; i++) {
    if (!/^(?:figure|fig\.?|table|chart|diagram)\s+\d+/i.test(rows[i].text) ||
      !/\b(?:shows?|illustrates?|presents?|depicts?|compares?|contains?|was|were|is|are|indicates?)\b/i.test(rows[i].text)) continue;
    let text = rows[i].text; const continuation = [];
    for (let j = i + 1; !complete(text) && j < Math.min(rows.length, i + 6); j++) {
      if (rows[j].groups.length !== 1 || Math.abs(rows[j].x - rows[i].x) > 12 || rows[j - 1].y - rows[j].y > rows[i].size * 2.5) break;
      continuation.push(rows[j]); text += ' ' + rows[j].text;
    }
    if (complete(text)) { captionStarts.add(rows[i]); for (const row of continuation) captionContinuations.add(row); }
  }
  // Repeated aligned, fragmented columns are table evidence. Long prose in
  // parallel columns is kept separate instead of being classified as cells.
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.groups.length < 2) continue;
    const neighbors = rows.filter(other => Math.abs(other.y - row.y) <= row.size * 6 && other.groups.length >= 2 &&
      row.groups.slice(0, 2).every((g, j) => Math.abs(g.x - other.groups[j].x) < 8));
    const fragmented = neighbors.filter(other => other.groups.filter(g => g.text.split(' ').length <= 4 && g.text.length < 40 && !complete(g.text)).length >= 2);
    if (neighbors.length >= 3 && fragmented.length / neighbors.length >= .65) {
      const cellStarts = row.groups.filter((group, j) => neighbors.filter(n => n.groups[j] && n.groups[j].text.split(' ').length <= 4 && n.groups[j].text.length < 40).length / neighbors.length >= .65).map(g => g.x);
      if (cellStarts.length >= 2) for (const candidate of neighbors) tableRows.set(candidate, cellStarts);
    }
  }
  for (const row of rows) {
    const skip = (reason, confidence, region = row) => { skipped.push({ page, text: region.text.slice(0, 160), reason, confidence, location: { x: region.x, y: row.y, width: region.end - region.x, height: row.size } }); };
    const key = row.text.replace(/\d+/g, '#').toLowerCase();
    if (row.groups.some(g => g.parts.some(part => Math.abs(part.transform[1]) > .1 || Math.abs(part.transform[2]) > .1))) { skip('rotated-text', .99); continue; }
    if (/^(references|bibliography|works cited)\s*$/i.test(row.text)) { referenceState.active = true; skip('references', .99); continue; }
    if (referenceState.active && /^(?:appendix|appendices|chapter)\b/i.test(row.text)) referenceState.active = false;
    if (referenceState.active) { skip('references', .99); continue; }
    if (/^\[\d+\]\s+.*\b(?:19|20)\d{2}\b/.test(row.text) || /^[A-Z][\p{L}'’-]+,\s+[A-Z]\..*\b(?:19|20)\d{2}\b/u.test(row.text)) { skip('bibliography-entry', .95); continue; }
    if (/^(?:\d+|[ivxlcdm]+)$/i.test(row.text)) { skip('page-number', .99); continue; }
    if ((row.y < data.height * .12 || row.y > data.height * .88) && repeated.has(key)) { skip('repeated-header-footer', .98); continue; }
    if (/\.{3,}\s*(?:\d+|[ivxlc]+)$/i.test(row.text) || /^(?:table of )?contents$/i.test(row.text)) { skip('table-of-contents', .98); continue; }
    if (tableRows.has(row)) {
      const cells = row.groups.filter(g => tableRows.get(row).some(x => Math.abs(g.x - x) < 8));
      skip('table-alignment', .9, { x: Math.min(...cells.map(g => g.x)), end: Math.max(...cells.map(g => g.end)), text: cells.map(g => g.text).join(' | ') });
      for (const group of row.groups.filter(g => !cells.includes(g))) eligible.push({ ...row, ...group, block: 0, caption: false, width: group.end - group.x });
      continue;
    }
    const proseColumnContext = rows.some(other => Math.abs(other.y - row.y) < row.size * 3 && other.groups.length >= 2 && other.groups.some(g => g.text.split(' ').length > 4));
    if (!proseColumnContext && row.groups.length >= 2 && row.groups.every(g => g.text.split(' ').length <= 4 && g.text.length < 40)) { skip('uncertain-cell-label-fragments', .6); continue; }
    const gridCells = data.regions.filter(r => r.kind === 'drawing' && r.height > row.size && r.height < row.size * 4 &&
      r.x <= row.x && r.x + r.width >= row.end && row.y >= r.y && row.y <= r.y + r.height);
    if (gridCells.some(cell => data.regions.filter(other => other.kind === 'drawing' && Math.abs(other.x - cell.x) < 3 && Math.abs(other.width - cell.width) < 3 && Math.abs(other.y - cell.y) < row.size * 8).length >= 2)) { skip('table-grid', .95); continue; }
    const caption = /^(?:fig(?:ure)?\.?|table|chart|diagram)\s+\d+[\d.]*\b[:.\s-]*/i.test(row.text);
    if (caption && !captionStarts.has(row) && !complete(row.text.replace(/^(?:fig(?:ure)?\.?|table|chart|diagram)\s+\d+[\d.]*\b[:.\s-]*/i, ''))) { skip('caption-label', .95); continue; }
    if (/^(?:\s*(?:const|let|var|function|class|import|export|return|def|SELECT|INSERT|public|private)\b.*[=;{(]|[{};]+$)|=>|\b\w+\([^)]*\)\s*[{;]/.test(row.text) ||
      row.text.includes('{') && row.text.includes('}') || /^(?:\/\/|#include|<\/?\w+>|\w+\([^)]*\)\s*;?$|(?:if|for|while|else|elif)\b.*[:{]$)/.test(row.text)) { skip('source-code', .96); continue; }
    const math = (row.text.match(/[=+×÷∑∫√≤≥≈∂∞^]/gu) || []).length;
    if (math && (row.text.split(/\s+/).length < 8 || math >= 3 && !complete(row.text))) { skip('equation', .95); continue; }
    if (!/\p{L}{2}/u.test(row.text)) { skip('isolated-symbols', .99); continue; }
    if (/^(?:https?:\/\/\S+|www\.\S+|\S+@\S+)$/i.test(row.text)) { skip('url-email', .99); continue; }
    const region = { x: row.x, y: row.y - row.size * .25, width: row.end - row.x, height: row.size };
    const insideImage = data.regions.some(r => r.kind === 'image' && overlaps(region, r) && r.width < data.width * .95 && r.height < data.height * .95);
    const insideDrawing = data.regions.filter(r => r.kind === 'drawing' && overlaps(region, r) && r.height > row.size * 1.5 && r.width > region.width && r.width < data.width * .9);
    const nearbyProse = rows.some(other => other !== row && Math.abs(other.y - row.y) <= row.size * 2.5 && Math.abs(other.x - row.x) < 12 && other.text.split(' ').length >= 6);
    if (!complete(row.text) && !captionStarts.has(row) && !captionContinuations.has(row) && (insideImage || insideDrawing.length) && !nearbyProse) {
      skip(row.text.split(' ').length <= 5 ? insideImage ? 'image-label' : 'diagram-chart-label' : 'uncertain-figure-fragment', row.text.split(' ').length <= 5 ? .9 : .6); continue;
    }
    const capitals = row.text === row.text.toUpperCase();
    const allBold = row.groups.every(g => g.parts.every(part => data.fonts.get(part.fontName)?.bold));
    if (!caption && row.text.split(' ').length <= 14 && (allBold || capitals || row.centered && row.text.split(' ').length < 6) && !/[.!?]["'”’)]?$/.test(row.text) && !complete(row.text) && !nearbyProse) { skip('heading', .9); continue; }
    for (const group of row.groups) eligible.push({ ...row, ...group, block: 0, caption, captionContinuation: captionContinuations.has(row), width: group.end - group.x });
  }
  // A skipped region breaks only prose in the same horizontal lane. A diagram
  // label beside a paragraph must not split that paragraph in the other column.
  for (const line of eligible) line.block = skipped.filter(s => s.location && s.location.y > line.y && s.location.x < line.end && s.location.x + s.location.width > line.x).length;
  return { eligible, skipped };
}
function reconstruct(lines, lexicon) {
  const paragraphs = []; let current;
  // Sort by persistent left edge to keep distinct columns apart. Each line is
  // assigned to its nearest column, not concatenated with the other column.
  const columns = lines.some(l => l.groups.length >= 2)
    ? [...new Set(lines.filter(l => l.groups.length >= 2).map(l => Math.round(l.x / 24) * 24))].sort((a, b) => a - b) : [];
  for (const line of lines) line.column = columns.length > 1 ? columns.reduce((best, x) => Math.abs(x - line.x) < Math.abs(best - line.x) ? x : best, columns[0]) : 0;
  const ordered = [...lines].sort((a, b) => a.page - b.page || a.column - b.column || b.y - a.y);
  const gaps = ordered.slice(1).map((l, i) => {
    const gap = ordered[i].y - l.y;
    return ordered[i].page === l.page && ordered[i].column === l.column && gap <= Math.max(ordered[i].size, l.size) * 3.2 ? gap : 0;
  }).filter(g => g > 0).sort((a, b) => a - b);
  const spacing = gaps[Math.floor((gaps.length - 1) / 2)] || 16;
  let previous;
  for (const line of ordered) {
    const crossPage = previous && previous.page !== line.page;
    const continuedPage = crossPage && previous.column === line.column && !/[.!?:;]["'”’)]?$/.test(previous.text) && /^[a-z]/.test(line.text);
    const interrupted = previous && previous.page === line.page && previous.y - line.y > spacing * 1.5;
    const indent = previous && line.x > previous.x + line.size * 1.4;
    if (!current || previous.column !== line.column || previous.page === line.page && previous.block !== line.block || crossPage && !continuedPage || interrupted || indent || line.caption || previous?.caption && !line.captionContinuation) {
      current = { text: '', spans: [], uncertainHyphens: [], complete: false,
        boundaryUncertain: Boolean(previous && (crossPage || previous.block !== line.block) && /^[a-z]/.test(line.text)) }; paragraphs.push(current);
    }
    let separator = current.text ? ' ' : '';
    const first = line.parts[0]?.str.match(/^\s*([\p{L}]+)/u)?.[1];
    const last = current.text.match(/([\p{L}]+)[-\u00ad]$/u);
    if (last && first) {
      const joined = last[1] + first;
      if (current.text.endsWith('\u00ad') || lexicon.has(joined.toLowerCase())) {
        current.text = current.text.slice(0, -1);
        const span = current.spans.at(-1); if (span) { span.end--; span.sourceEnd--; }
        separator = '';
      } else { separator = ''; current.uncertainHyphens.push({ start: current.text.length - last[0].length, end: current.text.length + first.length }); }
    }
    current.text += separator;
    let previousPart;
    for (const part of line.parts) {
      const connected = previousPart && /[\p{L}\d-]$/u.test(previousPart.str) && /^[\p{L}\d]/u.test(part.str) &&
        Math.abs(part.x - previousPart.x - previousPart.width) < part.size * .15;
      for (const token of part.str.matchAll(/\S+/gu)) {
        const firstToken = token.index === part.str.search(/\S/);
        if (current.text && !current.text.endsWith(' ') && !(firstToken && (connected || part === line.parts[0] && separator === ''))) current.text += ' ';
        const start = current.text.length; current.text += token[0];
        current.spans.push({ start, end: current.text.length, page: line.page, item: part.index,
          sourceStart: part.sourceOffset + token.index, sourceEnd: part.sourceOffset + token.index + token[0].length,
          original: token[0], x: part.x, y: part.y, width: part.width, height: part.height || part.size, fontName: part.fontName, fontSize: part.size });
      }
      previousPart = part;
      separator = ' ';
    }
    current.complete = complete(current.text); previous = line;
  }
  return paragraphs;
}
async function preprocessPdf(buffer, onProgress = () => {}) {
  onProgress({ stage: 'opening_pdf' });
  return withPdfDocument(buffer, async document => {
    onProgress({ stage: 'extracting', extractedPages: 0, totalPages: document.numPages });
    const pages = [], margins = new Map(), lexicon = new Set();
    for (let p = 1; p <= document.numPages; p++) {
      let data = await readPdfPage(document, p, { drawings: true });
      if (data.content.items.length > 6000 || data.content.items.reduce((n, item) => n + (item.str?.length || 0), 0) > 100000) {
        data = { ...data, content: { ...data.content, items: [] }, skipReason: 'uncertain-complex-page' };
      }
      pages.push(data);
      for (const row of pageRows(data, p)) {
        for (const word of row.text.match(/\p{L}{3,}/gu) || []) if (lexicon.size < 100000) lexicon.add(word.toLowerCase());
        if (row.y < data.height * .12 || row.y > data.height * .88) {
          const key = row.text.replace(/\d+/g, '#').toLowerCase();
          if (!margins.has(key)) margins.set(key, new Set()); margins.get(key).add(p);
        }
      }
      onProgress({ stage: 'extracting', extractedPages: p, totalPages: document.numPages });
      await yieldTurn();
    }
    const repeated = new Set([...margins].filter(([text, pageNumbers]) => text.length < 160 && !complete(text) && pageNumbers.size >= Math.min(3, Math.max(2, document.numPages))).map(([text]) => text));
    const skipped = [], lines = [], referenceState = { active: false };
    onProgress({ stage: 'preparing', extractedPages: document.numPages, totalPages: document.numPages });
    for (let i = 0; i < pages.length; i++) {
      const result = classifyPage(pages[i], i + 1, repeated, referenceState);
      skipped.push(...result.skipped); lines.push(...result.eligible);
      await yieldTurn();
    }
    const paragraphs = [];
    for (const paragraph of reconstruct(lines, lexicon)) {
      paragraph.excludedRanges = [...paragraph.text.matchAll(/https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi)].map(m => ({ start: m.index, end: m.index + m[0].length }));
      if (paragraph.complete && paragraph.text.length <= 8000) paragraphs.push(paragraph);
      else skipped.push({ page: paragraph.spans[0]?.page, reason: paragraph.text.length > 8000 ? 'oversized-paragraph' : 'uncertain-incomplete-fragment', confidence: .5, text: paragraph.text.slice(0, 160) });
    }
    return { paragraphs, skipped, totalPages: document.numPages, coordinateSystem: 'PDF user space; origin bottom-left; source-item bounding boxes' };
  });
}
module.exports = { preprocessPdf, classifyPage, reconstruct, pageRows, complete };
