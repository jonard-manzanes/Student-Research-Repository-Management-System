const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
require.extensions['.css'] = () => {};
const React = require('react');
const Module = require('node:module');
const originalLoad = Module._load;
Module._load = function(request, ...args) {
  if (request === 'react-router') return { ...originalLoad.call(this, request, ...args), useSearchParams: () => [new URLSearchParams(), () => {}] };
  return originalLoad.call(this, request, ...args);
};
const Page = require('../src/pages/student/Submit_Manuscript.tsx').default;
Module._load = originalLoad;
const auth = require('../src/hooks/useAuth.ts');
const adviser = require('../src/hooks/useAdviserAssignment.ts');
const service = require('../src/services/manuscriptService.ts');
const flush = () => new Promise(resolve => setImmediate(resolve));
function find(tree, predicate) {
  if (!React.isValidElement(tree)) return;
  if (predicate(tree)) return tree;
  for (const child of React.Children.toArray(tree.props.children)) { const result = find(child, predicate); if (result) return result; }
}
const result = { status: 'complete', title: 'Detected original title', abstract: 'Original abstract from PDF.',
  titlePage: 1, abstractPage: 12, titleConfidence: .9, abstractConfidence: .9, warnings: [],
  extractionMethod: { title: 'font-layout', abstract: 'heading-layout' } };
async function harness(run) {
  const originals = { state: React.useState, ref: React.useRef, effect: React.useEffect,
    auth: auth.useAuth, adviser: adviser.useAdviserAssignment, options: service.getManuscriptSubmissionOptions, extract: service.extractManuscriptMetadata };
  const states = [], refs = [], effects = []; let si, ri, ei; const pending = [];
  React.useState = initial => { const i = si++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; };
  React.useRef = initial => { const i = ri++; return refs[i] ||= { current: initial }; };
  React.useEffect = (effect, deps) => {
    const i = ei++, previous = effects[i];
    if (!previous || deps.some((d, n) => d !== previous.deps[n])) pending.push(() => {
      previous?.cleanup?.(); effects[i] = { deps, cleanup: effect() };
    });
  };
  auth.useAuth = () => ({ token: 'test', user: { id: 1 } });
  adviser.useAdviserAssignment = () => ({ data: null, error: '' });
  service.getManuscriptSubmissionOptions = async () => ({ student: { id: 1 }, students: [], programs: [], departments: [] });
  const requests = [];
  service.extractManuscriptMetadata = (pdf, token, signal) => new Promise((resolve, reject) => requests.push({ pdf, token, signal, resolve, reject }));
  const render = () => { si = ri = ei = 0; const tree = Page(); while (pending.length) pending.shift()(); return tree; };
  const field = id => find(render(), n => n.props.id === id);
  const upload = name => { find(render(), n => n.props['aria-label'] === 'Choose manuscript PDF').props.onChange({ currentTarget: { files: [new File(['%PDF-'], name, { type: 'application/pdf' })], value: name } }); render(); };
  const unmount = () => effects.forEach(e => e.cleanup?.());
  try { render(); await flush(); render(); await run({ render, field, upload, requests, unmount }); }
  finally { unmount(); React.useState = originals.state; React.useRef = originals.ref; React.useEffect = originals.effect;
    auth.useAuth = originals.auth; adviser.useAdviserAssignment = originals.adviser; service.getManuscriptSubmissionOptions = originals.options; service.extractManuscriptMetadata = originals.extract; }
}
test('upload automatically extracts into editable fields with loading and source-page feedback', async () => harness(async h => {
  h.upload('study.pdf'); await flush();
  assert.equal(h.requests.length, 1); assert.equal(h.requests[0].token, 'test');
  assert.equal(find(h.render(), n => n.props.role === 'status').props['aria-busy'], true);
  h.requests[0].resolve(result); await flush();
  assert.equal(h.field('manuscript-title').props.value, result.title);
  assert.equal(h.field('manuscript-abstract').props.value, result.abstract);
  assert.match(find(h.render(), n => n.props.role === 'status').props.children, /page 12/);
  h.field('manuscript-title').props.onChange({ target: { value: 'Edited title' } });
  assert.equal(h.field('manuscript-title').props.value, 'Edited title');
}));
test('manual edits including deliberately cleared fields survive an in-flight extraction', async () => harness(async h => {
  h.upload('study.pdf'); await flush();
  h.field('manuscript-title').props.onChange({ target: { value: 'My title' } });
  h.field('manuscript-abstract').props.onChange({ target: { value: 'My abstract' } });
  h.field('manuscript-abstract').props.onChange({ target: { value: '' } });
  h.requests[0].resolve(result); await flush();
  assert.equal(h.field('manuscript-title').props.value, 'My title');
  assert.equal(h.field('manuscript-abstract').props.value, '');
}));
test('removing PDF aborts extraction and rejects stale results', async () => harness(async h => {
  h.upload('old.pdf'); await flush();
  find(h.render(), n => n.props.children === 'Remove').props.onClick(); h.render();
  assert.equal(h.requests[0].signal.aborted, true);
  h.requests[0].resolve(result); await flush();
  assert.equal(h.field('manuscript-title').props.value, '');
}));
test('replacement PDF updates automatic values while keeping manual changes', async () => harness(async h => {
  h.upload('first.pdf'); await flush(); h.requests[0].resolve(result); await flush();
  h.field('manuscript-title').props.onChange({ target: { value: 'Manual title' } });
  find(h.render(), n => n.props.children === 'Remove').props.onClick(); h.render();
  h.upload('replacement.pdf'); await flush();
  h.requests[1].resolve({ ...result, title: 'Replacement title', abstract: 'Replacement original abstract.' }); await flush();
  assert.equal(h.field('manuscript-title').props.value, 'Manual title');
  assert.equal(h.field('manuscript-abstract').props.value, 'Replacement original abstract.');
}));
test('scanned PDF and network failures leave manual entry available', async () => harness(async h => {
  h.upload('scanned.pdf'); await flush();
  h.requests[0].resolve({ ...result, status: 'no_text', title: null, abstract: null, warnings: ['Scanned PDF: enter metadata manually.'] }); await flush();
  assert.equal(h.field('manuscript-title').props.value, '');
  assert.match(find(h.render(), n => n.props.role === 'status').props.children, /manually/);
  find(h.render(), n => n.props.children === 'Remove').props.onClick(); h.render();
  h.upload('other.pdf'); await flush(); h.requests[1].reject(new Error('offline')); await flush();
  assert.match(find(h.render(), n => n.props.role === 'status').props.children, /unavailable/);
}));
