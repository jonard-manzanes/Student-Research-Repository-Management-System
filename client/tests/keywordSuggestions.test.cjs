const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, filename);
const React = require('react');
const service = require('../src/services/manuscriptService.ts');
const { KeywordSuggestions } = require('../src/components/student/KeywordSuggestions.tsx');
function find(tree, predicate) {
  if (!React.isValidElement(tree)) return;
  if (predicate(tree)) return tree;
  for (const child of React.Children.toArray(tree.props.children)) { const result = find(child, predicate); if (result) return result; }
}
async function harness(run) {
  const original = { state: React.useState, ref: React.useRef, effect: React.useEffect, suggest: service.suggestManuscriptKeywords };
  const states = []; let index = 0; const ref = { current: null }; const notices = []; const applied = [];
  const props = { token: 'test-token', title: 'Crop detection', abstract: 'Research abstract', pdf: new File(['%PDF-'], 'study.pdf'), keywords: ['manual keyword'], disabled: false, onApply: values => applied.push(values), onNotice: notice => notices.push(notice) };
  React.useState = initial => { const slot = index++; if (!(slot in states)) states[slot] = initial; return [states[slot], value => { states[slot] = value; }]; };
  React.useRef = () => ref; React.useEffect = () => {};
  const render = () => { index = 0; return KeywordSuggestions(props); };
  try { await run({ render, props, notices, applied }); }
  finally { React.useState = original.state; React.useRef = original.ref; React.useEffect = original.effect; service.suggestManuscriptKeywords = original.suggest; }
}
test('suggestions only run on click, loading guards repeats, chips/apply-all require explicit action', async () => harness(async ({ render, props, notices, applied }) => {
  let resolve, calls = 0;
  service.suggestManuscriptKeywords = async (input, token) => { calls++; assert.equal(input.pdf, props.pdf); assert.equal(token, 'test-token'); return new Promise(done => { resolve = done; }); };
  const first = render(); assert.equal(calls, 0);
  find(first, node => node.props.children === 'Suggest Keywords').props.onClick();
  assert.equal(find(render(), node => node.props.children === 'Suggesting…').props.disabled, true);
  resolve({ keywords: ['random forest', 'image classification', 'manual keyword', 'crop disease detection', 'precision agriculture'] });
  await new Promise(done => setImmediate(done));
  assert.equal(calls, 1); assert.equal(notices[0].kind, 'success'); assert.deepEqual(applied, []);
  const tree = render();
  assert.equal(find(tree, node => node.type === 'button' && node.props.children === 'manual keyword').props.disabled, true);
  find(tree, node => node.type === 'button' && node.props.children === 'random forest').props.onClick(); assert.deepEqual(applied[0], ['random forest']);
  find(tree, node => node.props.children === 'Apply all').props.onClick(); assert.equal(applied[1].length, 5);
}));
test('missing PDF disables generation and API failure uses existing notice', async () => harness(async ({ render, props, notices, applied }) => {
  props.pdf = undefined;
  assert.equal(find(render(), node => node.props.children === 'Suggest Keywords').props.disabled, true);
  props.manuscriptId = 1;
  service.suggestManuscriptKeywords = async () => { throw new Error('Service unavailable'); };
  find(render(), node => node.props.children === 'Suggest Keywords').props.onClick();
  await new Promise(done => setImmediate(done));
  assert.equal(notices[0].kind, 'error'); assert.deepEqual(applied, []);
  assert.equal(find(render(), node => node.props.children === 'Suggest Keywords').props.disabled, false);
}));
