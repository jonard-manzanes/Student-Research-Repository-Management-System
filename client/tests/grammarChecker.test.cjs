const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
require.extensions['.css'] = () => {};
const React = require('react');
const api = require('../src/services/grammarService.ts');
const { GrammarChecker } = require('../src/components/GrammarChecker.tsx');
const flush = () => new Promise(resolve => setImmediate(resolve));
function find(tree, predicate) {
  if (!React.isValidElement(tree)) return;
  if (predicate(tree)) return tree;
  for (const child of React.Children.toArray(tree.props.children)) { const match = find(child, predicate); if (match) return match; }
}
const finding = { id: '1', original: 'are', correction: 'is', replacements: ['is'], explanation: 'Use singular agreement.', ruleId: 'AGREEMENT', category: 'Grammar', severity: null, page: 4, pages: [4], locations: [], context: 'This are a test.', sourceText: 'are' };
const completed = { status: 'completed', version: 2, versionId: 12, findings: Array.from({ length: 12 }, (_, i) => ({ ...finding, id: String(i), correction: i ? 'is' : null })), counts: { total: 12, spelling: 0, grammar: 12, punctuation: 0 }, pagesChecked: 10, totalPages: 12 };
async function harness(run) {
  const original = { state: React.useState, effect: React.useEffect, ref: React.useRef, request: api.requestGrammar, ignore: api.ignoreGrammarFinding, restore: api.restoreGrammarPreference };
  const states = [], effects = [], refs = [], pending = [], requests = []; let si, ei, ri;
  const props = { token: 'token', manuscriptId: 7, version: 2 };
  React.useState = initial => { const i = si++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; };
  React.useRef = initial => { const i = ri++; return refs[i] ||= { current: initial }; };
  React.useEffect = (callback, deps) => { const i = ei++, prev = effects[i]; if (!prev || deps.some((v, j) => v !== prev.deps[j])) pending.push(() => { prev?.cleanup?.(); effects[i] = { deps: [...deps], cleanup: callback() }; }); };
  api.requestGrammar = (token, id, method, signal) => new Promise((resolve, reject) => requests.push({ token, id, method, signal, resolve, reject }));
  const mutations = [];
  api.ignoreGrammarFinding = (token, id, input, signal) => new Promise((resolve, reject) => mutations.push({ token, id, input, signal, resolve, reject }));
  api.restoreGrammarPreference = (token, id, preferenceId, signal) => new Promise((resolve, reject) => mutations.push({ token, id, preferenceId, signal, resolve, reject }));
  const render = () => { si = ei = ri = 0; const tree = GrammarChecker(props); while (pending.length) pending.shift()(); return tree; };
  const unmount = () => effects.forEach(e => e.cleanup?.());
  try { render(); await flush(); await run({ render, props, requests, mutations, unmount }); }
  finally { unmount(); React.useState = original.state; React.useEffect = original.effect; React.useRef = original.ref; api.requestGrammar = original.request; api.ignoreGrammarFinding = original.ignore; api.restoreGrammarPreference = original.restore; }
}
test('initial view reads existing results only; explicit check starts background processing', async () => harness(async h => {
  assert.equal(h.requests[0].method, 'GET');
  h.requests[0].resolve({ status: 'idle', findings: [] }); await flush();
  find(h.render(), n => n.props.children === 'Check grammar').props.onClick(); h.render(); await flush();
  assert.equal(h.requests[1].method, 'POST'); assert.equal(h.requests[1].id, 7);
  h.requests[1].resolve(completed); await flush();
  const tree = h.render(); assert.equal(find(tree, n => n.props.className === 'grammar-findings').props.children.length, 8);
  assert(find(tree, n => n.props.children === 'No automatic replacement; review the explanation.'));
  find(tree, n => Array.isArray(n.props.children) && n.props.children[0] === 'Show more (').props.onClick();
  assert.equal(find(h.render(), n => n.props.className === 'grammar-findings').props.children.length, 12);
}));
test('offline service is nonblocking and allows retry', async () => harness(async h => {
  h.requests[0].reject(new Error('LanguageTool is offline')); await flush();
  const retry = find(h.render(), n => n.props.children === 'Retry grammar check'); assert.equal(retry.props.disabled, false);
  retry.props.onClick(); h.render(); await flush();
  assert.equal(h.requests[1].method, 'POST');
}));
test('initial loading does not pretend that PDF extraction has already produced zero pages', async () => harness(async h => {
  assert(find(h.render(), n => n.props.children === 'Loading grammar check status…'));
  assert.equal(find(h.render(), n => typeof n.props.children === 'string' && n.props.children.includes('Extracted 0')), undefined);
}));
test('a processing download shows the actual stage instead of zero extraction counters', async () => harness(async h => {
  h.requests[0].resolve({ status: 'processing', stage: 'downloading', findings: [], version: 2, extractedPages: 0, completedBatches: 0 }); await flush();
  assert(find(h.render(), n => n.props.children === 'Loading the saved manuscript PDF…'));
}));

test('final AI validation displays review progress rather than extraction progress', async () => harness(async h => {
  h.requests[0].resolve({ status: 'processing', stage: 'validating', findings: [],
    aiValidation: { status: 'processing', reviewedFindings: 16, totalFindings: 20, removedCount: 0 } }); await flush();
  assert(find(h.render(), n => n.props.children === 'AI reviewing findings in context (16 of 20)…'));
}));
test('results for a different PDF version are rejected and unmount cancels requests', async () => harness(async h => {
  h.requests[0].resolve({ ...completed, version: 3 }); await flush();
  assert(find(h.render(), n => typeof n.props.children === 'string' && n.props.children.includes('newer PDF version')));
  assert.equal(find(h.render(), n => n.props.className === 'grammar-findings'), undefined);
  h.unmount(); assert.equal(h.requests[0].signal.aborted, true);
}));
test('grammar transport uses authenticated, cancellable current-manuscript endpoints without PDF binaries', async () => {
  const original = global.fetch, controller = new AbortController();
  global.fetch = async (url, options) => {
    assert.match(url, /\/api\/grammar\/manuscripts\/7$/); assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer token'); assert.equal(options.signal, controller.signal);
    assert.equal(options.body, undefined); return { ok: true, json: async () => ({ success: true, data: completed }) };
  };
  try { assert.equal((await api.requestGrammar('token', 7, 'POST', controller.signal)).versionId, 12); }
  finally { global.fetch = original; }
});
test('spelling groups show frequency without hiding repeated misspellings; ignore and restore update counts', async () => harness(async h => {
  const spelling = [{ ...finding, id: 's1', original: 'recieve', category: 'Spelling', ruleId: 'SPELL' }, { ...finding, id: 's2', original: 'recieve', category: 'Spelling', ruleId: 'SPELL' }];
  const group = { key: 'recieve:SPELL', term: 'recieve', ruleId: 'SPELL', count: 2, visibleCount: 2, ignoredCount: 0, findingIds: ['s1', 's2'] };
  const report = { ...completed, findings: spelling, contentHash: 'a'.repeat(64), counts: { total: 2, spelling: 2, grammar: 0, punctuation: 0 }, termGroups: [group], ignoredFindings: [], ignorePreferences: [] };
  h.requests[0].resolve(report); await flush();
  assert.equal(find(h.render(), n => n.props.className === 'grammar-findings').props.children.length, 2);
  assert(find(h.render(), n => n.props.children === 'Frequency does not indicate correctness. Case and spelling rules are kept separate.'));
  find(h.render(), n => n.props.children === 'Ignore all occurrences in this manuscript').props.onClick(); await flush();
  assert.deepEqual(h.mutations[0].input, { findingId: 's1', scope: 'term', versionId: 12, contentHash: report.contentHash });
  const pref = { id: 'b'.repeat(64), term: 'recieve', ruleId: 'SPELL', scope: 'term', versionId: null };
  h.mutations[0].resolve({ ...report, findings: [], ignoredFindings: spelling, counts: { total: 0, spelling: 0, grammar: 0, punctuation: 0 }, ignorePreferences: [pref], termGroups: [{ ...group, visibleCount: 0, ignoredCount: 2 }] }); await flush();
  assert(find(h.render(), n => n.props.className === 'grammar-ignored'));
  assert.equal(find(h.render(), n => n.props.className === 'grammar-findings').props.children.length, 0);
  find(h.render(), n => n.props.children === 'Restore all occurrences').props.onClick(); await flush();
  assert.equal(h.mutations[1].preferenceId, pref.id); h.mutations[1].resolve(report); await flush();
  assert.equal(find(h.render(), n => n.props.className === 'grammar-findings').props.children.length, 2);
}));
test('ignore occurrence is version-bound and a save error leaves findings visible', async () => harness(async h => {
  h.requests[0].resolve({ ...completed, contentHash: 'a'.repeat(64) }); await flush();
  find(h.render(), n => n.props.children === 'Ignore this occurrence').props.onClick(); await flush();
  assert.equal(h.mutations[0].input.scope, 'occurrence'); assert.equal(h.mutations[0].input.versionId, 12);
  h.mutations[0].reject(new Error('Could not save ignore preference')); await flush();
  assert(find(h.render(), n => n.props.children === 'Could not save ignore preference'));
  assert.equal(find(h.render(), n => n.props.className === 'grammar-findings').props.children.length, 8);
}));
test('ignore transport sends selected finding identity only and restore uses a scoped delete', async () => {
  const original = global.fetch, input = { findingId: 'f1', scope: 'term', versionId: 12, contentHash: 'a'.repeat(64) };
  let calls = 0;
  global.fetch = async (url, options) => {
    if (!calls++) { assert.match(url, /\/7\/ignores$/); assert.deepEqual(JSON.parse(options.body), input); assert.equal(options.headers['Content-Type'], 'application/json'); }
    else { assert.match(url, /\/7\/ignores\/preference$/); assert.equal(options.method, 'DELETE'); }
    return { ok: true, json: async () => ({ success: true, data: completed }) };
  };
  try { await api.ignoreGrammarFinding('token', 7, input); await api.restoreGrammarPreference('token', 7, 'preference'); }
  finally { global.fetch = original; }
});

test('manual grammar refresh explicitly opts in while ordinary reads do not', async () => {
  const original = global.fetch; const urls = [];
  global.fetch = async (url, options) => { urls.push(url); return { ok: true, json: async () => ({ success: true, data: completed }) }; };
  try {
    await api.requestGrammar('token', 7, 'GET');
    await api.requestGrammar('token', 7, 'POST', undefined, true);
    assert.match(urls[0], /\/7$/); assert.match(urls[1], /\/7\?recheck=true$/);
  } finally { global.fetch = original; }
});
