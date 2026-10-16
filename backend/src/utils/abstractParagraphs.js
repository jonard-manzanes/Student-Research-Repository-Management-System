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

module.exports = { formatAbstractParagraphs };
