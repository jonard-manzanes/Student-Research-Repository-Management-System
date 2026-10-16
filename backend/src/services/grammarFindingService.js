function findingsForBatch(batch, matches) {
  const findings = [], seen = new Set();
  for (const match of matches) {
    if (!Number.isInteger(match.offset) || !Number.isInteger(match.length) || match.offset < 0 || match.length < 0) continue;
    const entry = batch.entries.find(e => match.offset >= e.start && match.offset + match.length <= e.start + e.paragraph.text.length);
    if (!entry) continue;
    const paragraph = entry.paragraph, offset = match.offset - entry.start, end = offset + match.length;
    if (paragraph.excludedRanges?.some(r => offset <= r.end && end >= r.start)) continue;
    const original = paragraph.text.slice(offset, end);
    const ruleId = match.rule?.id || 'UNKNOWN';
    const categoryId = match.rule?.category?.id || '';
    const issue = match.rule?.issueType || '';
    const category = issue === 'misspelling' || /SPELL|TYPOS/.test(categoryId) ? 'Spelling' : /PUNCT/.test(categoryId + ruleId) ? 'Punctuation' : issue === 'style' ? 'Style' : 'Grammar';
    if (original && !original.trim()) continue;
    const replacements = (match.replacements || []).map(r => r.value).filter(v => typeof v === 'string');
    if (replacements.length && replacements.every(v => v.replace(/\s+/g, '') === original.replace(/\s+/g, ''))) continue;
    if (category === 'Spelling' && paragraph.uncertainHyphens.some(h => offset < h.end && end > h.start)) continue;
    if (/BRACKET|PARENTH|UNPAIRED/.test(ruleId) && (!paragraph.complete || paragraph.boundaryUncertain)) continue;
    const spans = paragraph.spans.filter(s => match.length ? s.start < end && s.end > offset : s.start <= offset && s.end >= offset);
    if (!spans.length) continue;
    const locations = spans.map(s => ({ page: s.page, x: s.x, y: s.y, width: s.width, height: s.height,
      sourceStart: s.sourceStart, sourceEnd: s.sourceEnd, fontName: s.fontName, fontSize: s.fontSize }));
    const key = `${ruleId}:${spans[0].page}:${spans[0].item}:${spans[0].sourceStart}:${offset - spans[0].start}:${match.length}`;
    if (seen.has(key)) continue; seen.add(key);
    findings.push({ id: key, original, correction: replacements[0] ?? null, replacements,
      explanation: typeof match.message === 'string' && match.message.trim() ? match.message : 'Review this passage for a possible language issue; no automatic replacement is available.',
      ruleId, category, severity: match.type?.typeName || null, page: spans[0].page,
      pages: [...new Set(spans.map(s => s.page))], locations, offset, length: match.length,
      sourceText: spans.map(s => s.original).join(' '), context: paragraph.text.slice(Math.max(0, offset - 60), Math.min(paragraph.text.length, end + 60)) });
  }
  return findings;
}
function batches(paragraphs, max = 8000) {
  const result = []; let batch = { text: '', entries: [] };
  for (const paragraph of paragraphs) {
    if (paragraph.text.length > max) continue;
    if (batch.text.length && batch.text.length + paragraph.text.length + 2 > max) { result.push(batch); batch = { text: '', entries: [] }; }
    if (batch.text) batch.text += '\n\n';
    batch.entries.push({ start: batch.text.length, paragraph });
    let text = paragraph.text;
    for (const range of paragraph.excludedRanges || []) text = text.slice(0, range.start) + ' '.repeat(range.end - range.start) + text.slice(range.end);
    batch.text += text;
  }
  if (batch.text) result.push(batch);
  return result;
}
module.exports = { findingsForBatch, batches };
