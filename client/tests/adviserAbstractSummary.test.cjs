const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
const React = require('react');
const service = require('../src/services/adviserReviewService.ts');
const { AdviserAbstractSummary } = require('../src/components/workspace/AdviserAbstractSummary.tsx');
const flush = () => new Promise(resolve => setImmediate(resolve));
function find(tree, predicate) {
  if (!React.isValidElement(tree)) return;
  if (predicate(tree)) return tree;
  for (const child of React.Children.toArray(tree.props.children)) { const result = find(child, predicate); if (result) return result; }
}
async function harness(run, initial = {}) {
  const original = { state: React.useState, effect: React.useEffect, summarize: service.summarizeAdviserAbstract };
  const states = [], effects = [], requests = []; let si, ei;
  const pending = [], props = { token: 'test', manuscriptId: 1, abstract: 'Original saved abstract.', ...initial };
  React.useState = initial => { const i = si++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; };
  React.useEffect = (effect, deps) => {
    const i = ei++, previous = effects[i];
    if (!previous || deps.some((d, n) => d !== previous.deps[n])) pending.push(() => { previous?.cleanup?.(); effects[i] = { deps: [...deps], cleanup: effect() }; });
  };
  service.summarizeAdviserAbstract = (token, id, signal) => new Promise((resolve, reject) => requests.push({ token, id, signal, resolve, reject }));
  const render = () => { si = ei = 0; const tree = AdviserAbstractSummary(props); while (pending.length) pending.shift()(); return tree; };
  const unmount = () => effects.forEach(e => e.cleanup?.());
  try { render(); await flush(); await run({ props, requests, render, unmount }); }
  finally { unmount(); React.useState = original.state; React.useEffect = original.effect; service.summarizeAdviserAbstract = original.summarize; }
}
test('adviser summary generates automatically, shows loading and labels AI output without changing abstract', async () => harness(async h => {
  assert.equal(h.requests.length, 1); assert.equal(h.requests[0].id, 1);
  assert.match(h.render().props.children, /Generating AI summary/); assert.equal(h.requests.length, 1);
  h.requests[0].resolve({ summary: 'Concise AI summary.' }); await flush();
  assert(find(h.render(), n => n.props.children === 'Concise AI summary.'));
  assert(find(h.render(), n => typeof n.props.children === 'string' && n.props.children.includes('AI-generated')));
  assert.equal(h.props.abstract, 'Original saved abstract.');
}));
test('missing abstract never calls AI', async () => harness(async h => {
  assert.equal(h.requests.length, 0); assert.equal(h.render().props.children, 'No abstract was provided.');
}, { abstract: null }));
test('summary errors allow retry without blocking manuscript review', async () => harness(async h => {
  h.requests[0].reject(new Error('Temporarily unavailable')); await flush();
  assert(find(h.render(), n => n.props.children === 'Temporarily unavailable'));
  find(h.render(), n => n.props.children === 'Retry summary').props.onClick(); h.render(); await flush();
  assert.equal(h.requests.length, 2); h.requests[1].resolve({ summary: 'Retried summary.' }); await flush();
  assert(find(h.render(), n => n.props.children === 'Retried summary.'));
}));
test('changed manuscript and unmount cancel stale summary requests', async () => harness(async h => {
  h.props.manuscriptId = 2; h.render(); await flush();
  assert.equal(h.requests[0].signal.aborted, true);
  h.requests[0].resolve({ summary: 'Stale result.' }); await flush();
  assert.equal(find(h.render(), n => n.props.children === 'Stale result.'), undefined);
  h.unmount(); assert.equal(h.requests[1].signal.aborted, true);
}));
test('summary transport uses adviser authentication, cancellation and no client-provided abstract', async () => {
  const original = global.fetch; const controller = new AbortController();
  global.fetch = async (url, options) => {
    assert.match(url, /\/api\/adviser\/manuscripts\/7\/abstract-summary$/);
    assert.equal(options.method, 'POST'); assert.equal(options.headers.Authorization, 'Bearer token');
    assert.equal(options.signal, controller.signal); assert.equal(options.body, undefined);
    return { ok: true, status: 200, json: async () => ({ success: true, data: { summary: 'AI result.' } }) };
  };
  try { assert.deepEqual(await service.summarizeAdviserAbstract('token', 7, controller.signal), { summary: 'AI result.' }); }
  finally { global.fetch = original; }
});
