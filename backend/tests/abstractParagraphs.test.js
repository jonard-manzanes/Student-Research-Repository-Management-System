const { test } = require('node:test');
const assert = require('node:assert/strict');
const { formatAbstractParagraphs } = require('../src/utils/abstractParagraphs');
const row = (text, y, x = 72, page = 1) => ({ text, y, x, page, size: 12 });

test('consistent double-spaced source lines form one continuous paragraph', () => {
  assert.equal(formatAbstractParagraphs([
    row('  This   study examines', 700), row('student research\n\n repositories.', 676),
    row('The original wording', 652), row('remains unchanged.  ', 628),
  ]), 'This study examines student research repositories. The original wording remains unchanged.');
});
test('larger source paragraph gaps remain while normal line gaps disappear', () => {
  assert.equal(formatAbstractParagraphs([
    row('First paragraph', 700), row('continues here.', 676),
    row('Second paragraph', 628), row('continues here.', 604),
  ]), 'First paragraph continues here.\n\nSecond paragraph continues here.');
});
test('first-line paragraph indentation is preserved without extra blank lines', () => {
  assert.equal(formatAbstractParagraphs([
    row('First paragraph', 700, 96), row('continues here.', 676),
    row('Second paragraph', 652, 96), row('continues here.', 628),
  ]), 'First paragraph continues here.\n\nSecond paragraph continues here.');
});
test('a page break alone does not split a continuous paragraph', () => {
  assert.equal(formatAbstractParagraphs([
    row('A paragraph starts', 100), row('on this page and', 76),
    row('continues on the', 700, 72, 2), row('next page.', 676, 72, 2),
  ]), 'A paragraph starts on this page and continues on the next page.');
});
test('empty lines and repeated whitespace never change words or punctuation', () => {
  assert.equal(formatAbstractParagraphs([row('  Original\twords,', 700), row('   ', 688), row('  42% — unchanged! ', 676)]), 'Original words, 42% — unchanged!');
  assert.equal(formatAbstractParagraphs([]), '');
});
