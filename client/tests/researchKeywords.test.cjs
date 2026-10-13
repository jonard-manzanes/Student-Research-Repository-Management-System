const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { mergeResearchKeywords } = require('../src/utils/researchKeywords.ts');
test('individual/all suggestions preserve manual keywords and prevent normalized duplicates', () => {
  const manual = ['Random forest', 'Manual topic'];
  assert.deepEqual(mergeResearchKeywords(manual, ['random  forest', 'image classification']), [...manual, 'image classification']);
  assert.deepEqual(manual, ['Random forest', 'Manual topic']);
  const applied = mergeResearchKeywords(manual, ['image classification']);
  assert.deepEqual(mergeResearchKeywords(applied.filter(word => word !== 'image classification'), ['leaf recognition']), [...manual, 'leaf recognition']);
});
