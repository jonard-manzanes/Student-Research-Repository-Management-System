const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { cleanAbstractText, isAmbiguousAbstractLayout } = require('../src/utils/abstractParagraphs');
const { formatExtractedMetadata, validateAiParagraphs } = require('../src/services/pdfMetadataFormattingService');

const sentence = n => `Sentence ${n} describes the repository workflow for student research manuscripts in detail.`;
const base = { status: 'complete', titlePage: 1, abstractPage: 2, titleConfidence: .9, abstractConfidence: .9, extractionMethod: { title: 'font-layout', abstract: 'heading-layout' }, warnings: [] };
const env = { ...process.env };
beforeEach(() => { delete process.env.OPENAI_API_KEY; delete process.env.OPENAI_MODEL; });
afterEach(() => { process.env = { ...env }; });
function aiReply(paragraphs, calls = []) {
  return async (url, options) => {
    calls.push(JSON.parse(options.body));
    return { ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ paragraphs }) } }] }) };
  };
}

test('deterministic cleanup removes stray spaces and rejoins sentences split across paragraphs', () => {
  assert.equal(cleanAbstractText('This study ( conducted in 2026 ) uses QR codes , PDFs ; and APIs .\n\n\n\nThe results'),
    'This study (conducted in 2026) uses QR codes, PDFs; and APIs.\n\nThe results');
  assert.equal(cleanAbstractText('The system was\n\ndeveloped using React.\n\nIt was evaluated.'),
    'The system was developed using React.\n\nIt was evaluated.');
  assert.equal(cleanAbstractText('Results were significant.\n\nand consistent across groups.'), 'Results were significant. and consistent across groups.');
  assert.equal(cleanAbstractText('Values . . . remain; p < .05 holds: Keywords : AI'), 'Values . . . remain; p < .05 holds: Keywords: AI');
});
test('ambiguity detection flags fragmented, excessive or unbroken long layouts only', () => {
  assert.equal(isAmbiguousAbstractLayout([1, 2, 3].map(sentence).join(' ') + '\n\n' + [4, 5].map(sentence).join(' ')), false);
  assert.equal(isAmbiguousAbstractLayout(sentence(1) + '\n\nToo short.'), true);
  assert.equal(isAmbiguousAbstractLayout(Array.from({ length: 7 }, (_, i) => sentence(i)).join('\n\n')), true);
  assert.equal(isAmbiguousAbstractLayout(Array.from({ length: 40 }, (_, i) => sentence(i)).join(' ')), true);
});
test('title is title-cased without AI and the abstract is cleaned deterministically', async () => {
  process.env.OPENAI_API_KEY = 'key'; process.env.OPENAI_MODEL = 'model';
  const calls = [];
  const result = await formatExtractedMetadata({ ...base, title: 'MEDIREMIND: AN IOT-BASED REMINDER APP', abstract: `${sentence(1)} Results were strong ,\n\nconsistent and clear .` }, aiReply([], calls));
  assert.equal(result.title, 'MediRemind: An IoT-Based Reminder App');
  assert.equal(result.abstract, `${sentence(1)} Results were strong, consistent and clear.`);
  assert.deepEqual(result.formatting, { title: 'title-case', abstract: 'deterministic' });
  assert.equal(calls.length, 0);
  assert(result.warnings.some(warning => warning.includes('capitalization')));
});
test('ambiguous abstracts use validated AI paragraph breaks', async () => {
  process.env.OPENAI_API_KEY = 'key'; process.env.OPENAI_MODEL = 'model';
  const text = Array.from({ length: 40 }, (_, i) => sentence(i)).join(' ');
  const split = [Array.from({ length: 20 }, (_, i) => sentence(i)).join(' '), Array.from({ length: 20 }, (_, i) => sentence(i + 20)).join(' ')];
  const calls = [];
  const result = await formatExtractedMetadata({ ...base, title: null, abstract: text }, aiReply(split, calls));
  assert.equal(result.abstract, split.join('\n\n'));
  assert.equal(result.formatting.abstract, 'ai-assisted');
  assert.equal(calls.length, 1); assert.equal(JSON.parse(calls[0].messages[1].content).abstract, text);
});
test('AI output that changes, drops or reorders text falls back to the deterministic result', async () => {
  process.env.OPENAI_API_KEY = 'key'; process.env.OPENAI_MODEL = 'model';
  const text = Array.from({ length: 40 }, (_, i) => sentence(i)).join(' ');
  for (const paragraphs of [[text.replace('repository', 'archive')], [text.slice(0, 200)], [sentence(1), text.replace(sentence(1) + ' ', '')], ['not json']]) {
    const result = await formatExtractedMetadata({ ...base, title: null, abstract: text }, aiReply(paragraphs));
    assert.equal(result.abstract, text); assert.equal(result.formatting.abstract, 'deterministic');
  }
  const failing = await formatExtractedMetadata({ ...base, title: null, abstract: text }, async () => { throw new Error('offline'); });
  assert.equal(failing.abstract, text);
});
test('AI paragraph validation rejects mid-sentence breaks and invalid shapes', () => {
  assert.equal(validateAiParagraphs({ paragraphs: ['First half of', 'a sentence.'] }, 'First half of a sentence.'), null);
  assert.equal(validateAiParagraphs({ paragraphs: 'text' }, 'text'), null);
  assert.equal(validateAiParagraphs({ paragraphs: ['One.', ' Two. '] }, 'One. Two.'), 'One.\n\nTwo.');
});
test('missing metadata and the extractor result object are left intact', async () => {
  const original = { ...base, status: 'not_found', title: null, abstract: null, warnings: ['manual'] };
  const result = await formatExtractedMetadata(original);
  assert.deepEqual(result.formatting, { title: null, abstract: null });
  assert.deepEqual(original.warnings, ['manual']); assert.equal(result.title, null);
});
