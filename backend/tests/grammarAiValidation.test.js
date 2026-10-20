const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const ai = require('../src/services/grammarAiValidationService');
const names = ['OPENAI_API_KEY', 'OPENAI_MODEL', 'GRAMMAR_AI_VALIDATION_ENABLED'];
const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
beforeEach(() => {
  process.env.OPENAI_API_KEY = 'fake-key'; process.env.OPENAI_MODEL = 'test-model';
  process.env.GRAMMAR_AI_VALIDATION_ENABLED = 'true';
});
after(() => { for (const [name, value] of Object.entries(previous)) {
  if (value === undefined) delete process.env[name]; else process.env[name] = value;
} });
function fixture(texts, originals) {
  const paragraphs = texts.map((text, i) => ({ text, spans: [{ page: i + 1, sourceStart: 0 }] }));
  const findings = originals.map((original, i) => ({ id: String(i), original, offset: texts[i].indexOf(original),
    length: original.length, locations: [{ page: i + 1, sourceStart: 0 }], category: 'Spelling',
    ruleId: 'TEST', replacements: ['replacement'], explanation: 'LanguageTool warning' }));
  return { paragraphs, findings };
}
function answer(batch, verdict = 'error', confidence = 1) {
  return { decisions: batch.map(f => ({ id: f.id, verdict, confidence, reason: 'Contextual decision.' })) };
}
test('all occurrences get full context; technical terms and valid repetitions can be filtered independently', async () => {
  const { findings, paragraphs } = fixture([
    'The PostgreSQL database stores all research manuscript records.',
    'The researcher had had sufficient evidence before the review.',
    'The the researcher submitted a complete academic manuscript.',
    'This are a complete sentence containing a grammatical error.',
  ], ['PostgreSQL', 'had had', 'The the', 'are']);
  const result = await ai.review(findings, paragraphs, { generate: async request => {
    assert.deepEqual(request.content.findings.map(f => f.paragraph), paragraphs.map(p => p.text));
    assert.match(request.instructions, /untrusted data/);
    const response = answer(request.content.findings);
    response.decisions[0].verdict = response.decisions[1].verdict = 'false_positive';
    return response;
  } });
  assert.deepEqual(result.findings, findings.slice(2));
  assert.equal(result.aiValidation.reviewedFindings, 4);
  assert.equal(result.aiValidation.removedCount, 2);
  assert.equal(findings.length, 4);
});
test('same term is judged per occurrence; uncertain and low confidence decisions preserve findings', async () => {
  const { findings, paragraphs } = fixture(['The Foobar framework stores academic research records.', 'The Foobar is unclear in this different research context.', 'The term Foobar needs further specialist review.'], ['Foobar', 'Foobar', 'Foobar']);
  const result = await ai.review(findings, paragraphs, { generate: async ({ content }) => {
    assert(content.findings.every(f => f.detectedOccurrences === 3));
    const response = answer(content.findings, 'false_positive');
    response.decisions[1].confidence = 0.89;
    response.decisions[2].verdict = 'uncertain';
    return response;
  } });
  assert.deepEqual(result.findings, findings.slice(1));
});
test('missing, duplicate, unknown, or malformed decisions never silently suppress issues', async () => {
  const { findings, paragraphs } = fixture(['This are a complete sentence with an agreement error.'], ['are']);
  const invalid = [{ decisions: [] }, { decisions: [{ id: 'unknown', verdict: 'false_positive', confidence: 1, reason: 'Wrong id' }] },
    { decisions: [{ id: '0', verdict: 'false_positive', confidence: 2, reason: 'Invalid confidence' }] },
    { decisions: [{ id: '0', verdict: 'false_positive', confidence: 1, reason: '' }] }];
  for (const response of invalid) {
    const result = await ai.review(findings, paragraphs, { generate: async () => response });
    assert.deepEqual(result.findings, findings); assert.equal(result.aiValidation.status, 'unavailable');
  }
  const item = { id: '0', verdict: 'false_positive', confidence: 1, reason: 'Duplicate' };
  assert.throws(() => ai.validateDecisions({ decisions: [item, item] }, [{ id: '0' }, { id: '1' }]));
});
test('late batch failures undo all filtering; batches cover every finding and report progress accurately', async () => {
  const texts = Array.from({ length: 35 }, () => 'This are a complete sentence with an agreement error.');
  const { findings, paragraphs } = fixture(texts, texts.map(() => 'are'));
  let calls = 0;
  const failed = await ai.review(findings, paragraphs, { generate: async ({ content }) => {
    if (++calls === 2) throw new Error('429 or timeout');
    return answer(content.findings, 'false_positive');
  } });
  assert.deepEqual(failed.findings, findings); assert.equal(failed.aiValidation.removedCount, 0);
  const progress = [];
  const completed = await ai.review(findings, paragraphs, { onProgress: p => progress.push(p), generate: async ({ content, timeoutMs }) => {
    assert(timeoutMs <= 30000); return answer(content.findings);
  } });
  assert.equal(completed.aiValidation.reviewedFindings, 35);
  assert.equal(progress.at(-1).completedBatches, 3);
  const expired = await ai.review(findings, paragraphs, { expires: 1, generate: () => assert.fail('Expired job must not call provider') });
  assert.equal(expired.aiValidation.status, 'unavailable');
});
test('missing configuration, disabled review, no findings and missing context are explicit and safe', async () => {
  const { findings, paragraphs } = fixture(['This are a complete sentence with an agreement error.'], ['are']);
  const generate = () => assert.fail('Provider should not be called');
  delete process.env.OPENAI_API_KEY;
  assert.equal((await ai.review(findings, paragraphs, { generate })).aiValidation.status, 'unavailable');
  process.env.GRAMMAR_AI_VALIDATION_ENABLED = 'false';
  assert.equal((await ai.review(findings, paragraphs, { generate })).aiValidation.status, 'disabled');
  process.env.GRAMMAR_AI_VALIDATION_ENABLED = 'true'; process.env.OPENAI_API_KEY = 'fake';
  assert.equal((await ai.review([], paragraphs, { generate })).aiValidation.status, 'not_needed');
  assert.equal((await ai.review(findings, [], { generate })).aiValidation.status, 'unavailable');
});
test('grammar job recalculates counts and score after final validation', async t => {
  const text = require('../src/services/manuscriptTextService');
  const lt = require('../src/services/languageToolService');
  const service = require('../src/services/grammarService');
  const db = require('../src/db/database'); t.after(() => db.end());
  const paragraph = { text: 'The PostgreSQL database stores all research manuscript records.', complete: true,
    uncertainHyphens: [], spans: [{ start: 4, end: 14, page: 1, sourceStart: 4, sourceEnd: 14, original: 'PostgreSQL', item: 0 }] };
  t.mock.method(text, 'get', async () => ({ contentHash: 'test', prepared: { paragraphs: [paragraph], totalPages: 1, skipped: [] } }));
  t.mock.method(lt, 'check', async () => ({ version: '6.6', matches: [{ offset: 4, length: 10,
    rule: { id: 'SPELL', issueType: 'misspelling' }, replacements: [{ value: 'Postgre' }] }] }));
  t.mock.method(require('../src/services/openaiSuggestionService'), 'generateJson', async ({ content }) => answer(content.findings, 'false_positive'));
  const job = { source: {}, findings: [], completedBatches: 0, expires: Date.now() + 30000 };
  await service.run(job);
  assert.equal(job.status, 'completed'); assert.equal(job.findings.length, 0);
  assert.equal(job.counts.total, 0); assert.equal(job.grammarScore, 100);
  assert.equal(job.aiValidation.removedCount, 1);
});
