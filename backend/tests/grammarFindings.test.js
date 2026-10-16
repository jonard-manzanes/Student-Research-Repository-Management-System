const { test } = require('node:test');
const assert = require('node:assert/strict');
const { batches, findingsForBatch } = require('../src/services/grammarFindingService');
const { reconstruct } = require('../src/services/grammarPreprocessingService');
function line(text, y, page = 1, block = 0) {
  return { text, x: 72, y, page, column: 0, size: 12, block, groups: [{}], parts: [{ str: text, index: Math.round(y), sourceOffset: Math.round(y), x: 72, y, width: 400, height: 12, size: 12, fontName: 'font' }] };
}
const match = (offset, length, rule = 'AGREEMENT', replacements = ['is'], category = 'GRAMMAR') => ({ offset, length, message: 'Review agreement.', replacements: replacements.map(value => ({ value })), rule: { id: rule, category: { id: category }, issueType: category === 'TYPOS' ? 'misspelling' : 'grammar' } });
test('line-end hyphens are repaired only with soft-hyphen or intact-word evidence', () => {
  const lines = [line('The research evaluates manage-', 700), line('ment techniques in the complete academic repository.', 684)];
  assert.equal(reconstruct(lines, new Set(['management']))[0].text, 'The research evaluates management techniques in the complete academic repository.');
  const uncertain = reconstruct(lines, new Set())[0];
  assert(uncertain.text.includes('manage-ment')); assert.equal(uncertain.uncertainHyphens.length, 1);
  const batch = batches([uncertain])[0];
  const offset = batch.text.indexOf('manage-ment');
  assert.equal(findingsForBatch(batch, [match(offset, 11, 'SPELLING', [], 'TYPOS')]).length, 0);
  assert.equal(findingsForBatch(batch, [match(4, 8)]).length, 1);
});
test('whitespace-only and duplicate findings are filtered without suppressing real corrections', () => {
  const paragraph = reconstruct([line('This are a complete original academic research sentence.', 700)], new Set())[0];
  const batch = batches([paragraph])[0];
  const genuine = match(5, 3);
  const result = findingsForBatch(batch, [genuine, genuine, match(8, 1, 'WHITESPACE', ['  '])]);
  assert.equal(result.length, 1); assert.equal(result[0].ruleId, 'AGREEMENT');
  const withoutReplacement = findingsForBatch(batch, [match(5, 3, 'EXPLANATION_ONLY', [])])[0];
  assert.equal(withoutReplacement.correction, null); assert(withoutReplacement.explanation);
});
test('excluded inline URLs retain source offsets and are never sent to LanguageTool', () => {
  const paragraph = reconstruct([line('This are a complete research sentence with https://example.org evidence.', 700)], new Set())[0];
  const start = paragraph.text.indexOf('https://'); paragraph.excludedRanges = [{ start, end: start + 'https://example.org'.length }];
  const batch = batches([paragraph])[0];
  assert(!batch.text.includes('https://')); assert.equal(batch.text.length, paragraph.text.length);
  assert.equal(findingsForBatch(batch, [match(start, 5)]).length, 0);
  assert.equal(findingsForBatch(batch, [match(5, 3)]).length, 1);
});
test('unpaired-bracket findings are hidden only at uncertain extraction boundaries', () => {
  const paragraph = reconstruct([line('This research contains an unmatched ( bracket in its original sentence.', 700)], new Set())[0];
  const bracket = match(paragraph.text.indexOf('('), 1, 'EN_UNPAIRED_BRACKETS', []);
  assert.equal(findingsForBatch(batches([paragraph])[0], [bracket]).length, 1);
  paragraph.boundaryUncertain = true;
  assert.equal(findingsForBatch(batches([paragraph])[0], [bracket]).length, 0);
});
test('batches never split paragraphs or accept matches across paragraph separators', () => {
  const a = reconstruct([line('This are a complete original academic research sentence.', 700)], new Set())[0];
  const b = reconstruct([line('This are another complete original academic research sentence.', 600)], new Set())[0];
  assert.equal(batches([a, b], 65).length, 2);
  const batch = batches([a, b])[0];
  assert.equal(findingsForBatch(batch, [match(a.text.length - 2, 6)]).length, 0);
});
