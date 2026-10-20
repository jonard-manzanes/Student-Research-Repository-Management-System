const normalizeWhitespace = text => text.replace(/\s+/gu, ' ').trim();

// Formatting only: the caller has already selected the abstract's source lines.
function formatAbstractParagraphs(lines) {
  lines = lines.filter(line => line.text.trim());
  const pages = new Map();
  for (const line of lines) {
    if (!pages.has(line.page)) pages.set(line.page, []);
    pages.get(line.page).push(line);
  }
  const metrics = new Map();
  for (const [page, rows] of pages) {
    const gaps = rows.slice(1).map((row, i) => rows[i].y - row.y).filter(gap => gap > 0).sort((a, b) => a - b);
    // Use the document's usual baseline spacing, including double spacing,
    // rather than mistaking every gap larger than a font size for a paragraph.
    const spacing = gaps.length ? gaps[Math.floor((gaps.length - 1) / 2)] : (rows[0]?.size || 12) * 1.2;
    metrics.set(page, { spacing, left: Math.min(...rows.map(row => row.x)) });
  }
  const paragraphs = [];
  let paragraph = [], previous;
  for (const line of lines) {
    const text = normalizeWhitespace(line.text);
    if (!text) continue;
    const { spacing, left } = metrics.get(line.page);
    const indented = line.x > left + line.size * 1.2;
    const previousMetrics = previous && metrics.get(previous.page);
    const previousIndented = previous && previous.x > previousMetrics.left + previous.size * 1.2;
    const extraGap = previous && previous.page === line.page && previous.y - line.y > spacing * 1.45;
    if (previous && (extraGap || (indented && (!previousIndented || previous.page !== line.page)))) {
      paragraphs.push(paragraph.join(' '));
      paragraph = [];
    }
    paragraph.push(text);
    previous = line;
  }
  if (paragraph.length) paragraphs.push(paragraph.join(' '));
  return paragraphs.join('\n\n');
}

// A paragraph may end only at sentence-final punctuation, optionally followed by closing quotes/brackets.
const sentenceEnd = /[.!?:;]["'”’)\]]*$/u;

// Text-level cleanup after layout reconstruction. Only whitespace changes: stray spaces before
// punctuation or inside brackets are removed, and paragraphs split mid-sentence are rejoined.
function cleanAbstractText(text) {
  const paragraphs = text.split(/\n\s*\n/u).map(paragraph => normalizeWhitespace(paragraph)
    .replace(/(?<=[\p{L}\p{N}%)\]"”’])\s+(?=[,;!?](?:\s|$))/gu, '')
    .replace(/(?<=\p{L})\s+(?=:(?:\s|$))/gu, '')
    .replace(/(?<=[\p{L}\p{N})\]"”’])\s+(?=\.(?:\s+(?!\.)|$))/gu, '')
    .replace(/(?<=[([])\s+(?=[\p{L}\p{N}])/gu, '')
    .replace(/(?<=[\p{L}\p{N}.%])\s+(?=[)\]])/gu, '')).filter(Boolean);
  const merged = [];
  for (const paragraph of paragraphs) {
    if (merged.length && (!sentenceEnd.test(merged.at(-1)) || /^\p{Ll}/u.test(paragraph))) merged[merged.length - 1] += ' ' + paragraph;
    else merged.push(paragraph);
  }
  return merged.join('\n\n');
}

// Paragraph structure that layout rules cannot settle reliably: fragmented short paragraphs,
// too many paragraphs, or a very long block whose original breaks were probably lost.
function isAmbiguousAbstractLayout(text) {
  const paragraphs = text.split('\n\n'), words = paragraph => paragraph.split(' ').length;
  return paragraphs.length > 6 || (paragraphs.length > 1 && paragraphs.some(paragraph => words(paragraph) < 12)) ||
    (paragraphs.length === 1 && words(paragraphs[0]) > 400);
}

module.exports = { formatAbstractParagraphs, cleanAbstractText, isAmbiguousAbstractLayout, normalizeWhitespace, sentenceEnd };
