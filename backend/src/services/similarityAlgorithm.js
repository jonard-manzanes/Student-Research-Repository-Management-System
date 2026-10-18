const { createHash } = require('node:crypto');
const VERSION = 'internal-tfidf-ngram-v1';
const STOP = new Set('a an the and or but to of in on for with by as at from is are was were be been being it its this that these those we our they their he she you your not can may will would could should has have had do does did into than then also'.split(' '));
const NGRAM = 8, MIN_PASSAGE = 12;
function features(prepared) {
  const paragraphs = [], terms = Object.create(null); let wordCount = 0;
  for (const paragraph of prepared.paragraphs) {
    const firstPage = paragraph.spans[0]?.page || null;
    // Only recognizable short cover-page declarations; research prose is retained.
    if (firstPage && firstPage <= 2 && paragraph.text.length < 800 && /^(?:republic of the philippines|eastern visayas state university|a (?:thesis|research manuscript) (?:presented|submitted) to|in partial fulfillment of the requirements)\b/i.test(paragraph.text.trim())) continue;
    const words = [], starts = [], ends = [], pages = [];
    let spanIndex = 0;
    for (const match of paragraph.text.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu)) {
      const word = match[0].normalize('NFKC').toLowerCase();
      words.push(word); starts.push(match.index); ends.push(match.index + match[0].length);
      while (spanIndex < paragraph.spans.length - 1 && paragraph.spans[spanIndex].end <= match.index) spanIndex++;
      pages.push(paragraph.spans[spanIndex]?.page || firstPage);
      if (word.length > 1 && word.length <= 128 && !STOP.has(word)) terms[word] = (terms[word] || 0) + 1;
    }
    if (!words.length) continue;
    paragraphs.push({ text: paragraph.text, words, starts, ends, pages, base: wordCount }); wordCount += words.length;
  }
  const normalizedHash = createHash('sha256').update(paragraphs.map(paragraph => paragraph.words.join(' ')).join('\n')).digest('hex');
  return { paragraphs, terms, wordCount, normalizedHash };
}
function cosine(left, right, df, count) {
  const weight = (term, frequency) => (1 + Math.log(frequency)) * (1 + Math.log((count + 1) / ((df[term] || 0) + 1)));
  let leftNorm = 0, rightNorm = 0, dot = 0;
  for (const [term, frequency] of Object.entries(left)) { const value = weight(term, frequency); leftNorm += value * value; if (Object.hasOwn(right, term)) dot += value * weight(term, right[term]); }
  for (const [term, frequency] of Object.entries(right)) { const value = weight(term, frequency); rightNorm += value * value; }
  return leftNorm && rightNorm ? Math.min(100, Math.max(0, 100 * dot / Math.sqrt(leftNorm * rightNorm))) : 0;
}
function passages(target, source) {
  const index = new Map();
  source.paragraphs.forEach((paragraph, p) => {
    for (let i = 0; i <= paragraph.words.length - NGRAM; i++) {
      const key = paragraph.words.slice(i, i + NGRAM).join(' ');
      const entries = index.get(key) || [];
      if (entries.length < 4) entries.push({ p, i });
      index.set(key, entries);
    }
  });
  const matches = [], ranges = []; let matchCount = 0;
  for (const paragraph of target.paragraphs) {
    for (let i = 0; i <= paragraph.words.length - NGRAM; i++) {
      const anchors = index.get(paragraph.words.slice(i, i + NGRAM).join(' '));
      if (!anchors) continue;
      let best;
      for (const anchor of anchors) {
        const other = source.paragraphs[anchor.p]; let start = i, position = anchor.i, length = NGRAM;
        while (start > 0 && position > 0 && paragraph.words[start - 1] === other.words[position - 1]) { start--; position--; length++; }
        while (start + length < paragraph.words.length && position + length < other.words.length && paragraph.words[start + length] === other.words[position + length]) length++;
        if (length >= MIN_PASSAGE && (!best || length > best.length)) best = { other, start, position, length };
      }
      if (!best) continue;
      const { other, start, position, length } = best;
      ranges.push([paragraph.base + start, paragraph.base + start + length]); matchCount++;
      if (matches.length < 20) {
        const shown = Math.min(length, 80);
        matches.push({ currentText: paragraph.text.slice(paragraph.starts[start], paragraph.ends[start + shown - 1]),
          sourceText: other.text.slice(other.starts[position], other.ends[position + shown - 1]),
          currentPages: [...new Set(paragraph.pages.slice(start, start + length).filter(Boolean))],
          sourcePages: [...new Set(other.pages.slice(position, position + length).filter(Boolean))],
          matchedWords: length, similarity: 100, excerptTruncated: shown < length });
      }
      i = Math.max(i, start + length - 1);
    }
  }
  return { matches, ranges, matchCount, passagesTruncated: matchCount > matches.length };
}
function coverage(ranges, words) {
  let covered = 0, end = 0;
  for (const [start, finish] of ranges.sort((a, b) => a[0] - b[0])) { covered += Math.max(0, finish - Math.max(start, end)); end = Math.max(end, finish); }
  return { coveredWords: covered, overallSimilarity: words ? Math.min(100, Math.round(10000 * covered / words) / 100) : 0 };
}
module.exports = { VERSION, features, cosine, passages, coverage, NGRAM, MIN_PASSAGE };
