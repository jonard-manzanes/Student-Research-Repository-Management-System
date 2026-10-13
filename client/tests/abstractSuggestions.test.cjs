const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, filename);
const React = require('react');
const service = require('../src/services/manuscriptService.ts');
const { AbstractSummarySuggestions } = require('../src/components/student/AbstractSummarySuggestions.tsx');
function find(tree, predicate) {
  if (!React.isValidElement(tree)) return;
  if (predicate(tree)) return tree;
  for (const child of React.Children.toArray(tree.props.children)) { const result = find(child, predicate); if (result) return result; }
}
async function harness(run, abstract = '') {
  const originals = { state: React.useState, ref: React.useRef, effect: React.useEffect, suggest: service.suggestManuscriptAbstract };
  const states = []; const ref = { current: null }; let index = 0, cleanup;
  const notices = [], applied = [];
  const props = { title: 'Research title', abstract, token: 'test-token', pdf: new File(['%PDF-'], 'study.pdf'), disabled: false,
    children: React.createElement('textarea', { id: 'manuscript-abstract', value: abstract }),
    onApply: value => { applied.push(value); props.abstract = value; }, onNotice: notice => notices.push(notice) };
  React.useState = initial => { const slot = index++; if (!(slot in states)) states[slot] = initial; return [states[slot], value => { states[slot] = value; }]; };
  React.useRef = () => ref; React.useEffect = effect => { cleanup = effect(); };
  const render = () => { index = 0; return AbstractSummarySuggestions(props); };
  const click = text => find(render(), element => element.props.children === text).props.onClick();
  try { await run({ props, notices, applied, render, click, unmount: () => cleanup?.() }); }
  finally { React.useState = originals.state; React.useRef = originals.ref; React.useEffect = originals.effect; service.suggestManuscriptAbstract = originals.suggest; }
}
const summary = 'Suggested academic summary based on manuscript evidence.';
const flush = () => new Promise(resolve => setImmediate(resolve));

test('generation is explicit, guards repeated clicks, and displays a preview without applying it', async () => harness(async ({ props, render, click, notices, applied }) => {
  let resolve, calls = 0;
  service.suggestManuscriptAbstract = async (input, token, signal) => {
    calls++; assert.equal(input.pdf, props.pdf); assert.equal(input.abstract, 'Original abstract'); assert.equal(token, 'test-token'); assert(signal instanceof AbortSignal);
    return new Promise(done => { resolve = done; });
  };
  render(); assert.equal(calls, 0);
  click('Suggest Summary');
  assert.equal(find(render(), node => node.props.children === 'Suggesting summary…').props.disabled, true);
  find(render(), node => node.props.children === 'Suggesting summary…').props.onClick(); assert.equal(calls, 1);
  resolve({ summary, incomplete: false }); await flush();
  assert(find(render(), node => node.props.className === 'abstract-summary-text' && node.props.children === summary));
  assert.equal(notices[0].kind, 'success'); assert.equal(props.abstract, 'Original abstract'); assert.deepEqual(applied, []);
}, 'Original abstract'));

test('Use Summary fills an empty abstract only on explicit acceptance', async () => harness(async ({ props, render, click, applied, notices }) => {
  service.suggestManuscriptAbstract = async () => ({ summary, incomplete: false });
  click('Suggest Summary'); await flush(); click('Use Summary');
  assert.deepEqual(applied, [summary]); assert.equal(props.abstract, summary); assert.equal(notices.at(-1).kind, 'success');
  assert.equal(find(render(), node => node.props.className === 'abstract-summary-preview'), undefined);
}));

test('existing abstract requires inline confirmation; keeping text and confirming replacement work', async () => harness(async ({ props, render, click, applied }) => {
  service.suggestManuscriptAbstract = async () => ({ summary, incomplete: false });
  click('Suggest Summary'); await flush(); click('Use Summary');
  assert(find(render(), node => node.props['aria-label'] === 'Confirm abstract replacement')); assert.deepEqual(applied, []);
  click('Keep Current Abstract'); assert.equal(props.abstract, 'Manually entered text'); assert.deepEqual(applied, []);
  click('Use Summary'); click('Replace Abstract'); assert.deepEqual(applied, [summary]);
}, 'Manually entered text'));

test('text entered after generation still requires confirmation and Dismiss never changes it', async () => harness(async ({ props, render, click, applied }) => {
  service.suggestManuscriptAbstract = async () => ({ summary, incomplete: false });
  click('Suggest Summary'); await flush(); props.abstract = 'New manual text'; click('Use Summary');
  assert(find(render(), node => node.props['aria-label'] === 'Confirm abstract replacement'));
  click('Dismiss'); assert.equal(props.abstract, 'New manual text'); assert.deepEqual(applied, []);
  assert.equal(find(render(), node => node.props.className === 'abstract-summary-preview'), undefined);
}));

test('incomplete manuscript suggestions are clearly labeled and remain editable', async () => harness(async ({ props, render, click }) => {
  service.suggestManuscriptAbstract = async () => ({ summary, incomplete: true });
  click('Suggest Summary'); await flush();
  assert(find(render(), node => typeof node.props.children === 'string' && node.props.children.startsWith('Based on incomplete content.')));
  assert(find(render(), node => node.type === 'textarea')); click('Use Summary');
  props.abstract += ' Student revision.'; assert(props.abstract.endsWith('Student revision.'));
}));

test('missing upload/session and saving states disable generation; failures allow retry', async () => harness(async ({ props, render, click, notices, applied }) => {
  const enabledPdf = props.pdf;
  props.pdf = undefined; assert.equal(find(render(), node => node.props.children === 'Suggest Summary').props.disabled, true);
  props.manuscriptId = 1; assert.equal(find(render(), node => node.props.children === 'Suggest Summary').props.disabled, false);
  props.token = null; assert.equal(find(render(), node => node.props.children === 'Suggest Summary').props.disabled, true);
  props.token = 'test-token'; props.pdf = enabledPdf; props.disabled = true;
  assert.equal(find(render(), node => node.props.children === 'Suggest Summary').props.disabled, true);
  props.disabled = false; service.suggestManuscriptAbstract = async () => { throw new Error('AI unavailable'); };
  click('Suggest Summary'); await flush(); assert.equal(notices.at(-1).message, 'AI unavailable'); assert.deepEqual(applied, []);
  assert.equal(find(render(), node => node.props.children === 'Suggest Summary').props.disabled, false);
}));

test('unmount cancels stale PDF/title requests without applying results or sending a success notice', async () => harness(async ({ render, click, unmount, notices, applied }) => {
  let resolve, signal;
  service.suggestManuscriptAbstract = async (input, token, requestSignal) => { signal = requestSignal; return new Promise(done => { resolve = done; }); };
  click('Suggest Summary'); unmount(); assert.equal(signal.aborted, true);
  resolve({ summary, incomplete: false }); await flush(); assert.deepEqual(applied, []); assert.deepEqual(notices, []);
}));

test('API uses protected multipart JSON response and preserves abort/network/auth error handling', async () => {
  const original = global.fetch; const originalWindow = global.window;
  let captured, expired = false;
  global.window = { dispatchEvent: () => { expired = true; } };
  try {
    global.fetch = async (url, options) => { captured = { url, options }; return new Response(JSON.stringify({ success: true, data: { summary, incomplete: false } }), { status: 200 }); };
    const file = new File(['%PDF-'], 'study.pdf'), controller = new AbortController();
    const result = await service.suggestManuscriptAbstract({ title: 'Title', abstract: 'Existing', pdf: file, manuscriptId: 1 }, 'test-token', controller.signal);
    assert.equal(result.summary, summary); assert(captured.url.endsWith('/api/manuscripts/abstract-suggestions'));
    assert.equal(captured.options.headers.Authorization, 'Bearer test-token'); assert.equal(captured.options.signal, controller.signal);
    assert.equal(captured.options.body.get('abstract'), 'Existing'); assert.equal(captured.options.body.get('manuscriptId'), '1'); assert.equal(captured.options.body.get('pdf').name, 'study.pdf');
    global.fetch = async () => new Response(JSON.stringify({ success: false, message: 'Session expired' }), { status: 401 });
    await assert.rejects(service.suggestManuscriptAbstract({ title: 'Title' }, 'token'), /Session expired/); assert.equal(expired, true);
    global.fetch = async () => new Response(JSON.stringify({ success: true, data: { summary: 42 } }));
    await assert.rejects(service.suggestManuscriptAbstract({ title: 'Title' }, 'token'), /unreadable summary/);
    global.fetch = async () => { throw new Error('network'); };
    await assert.rejects(service.suggestManuscriptAbstract({ title: 'Title' }, 'token'), /Could not connect/);
    controller.abort(); await assert.rejects(service.suggestManuscriptAbstract({ title: 'Title' }, 'token', controller.signal), /network/);
  } finally { global.fetch = original; if (originalWindow === undefined) delete global.window; else global.window = originalWindow; }
});

test('summary preview supports narrow form widths and wrapping actions without fixed sizing', () => {
  const css = fs.readFileSync(require.resolve('../src/pages/student/submit-manuscript.css'), 'utf8');
  const rule = name => css.match(new RegExp('\\.' + name + '\\s*\\{([^}]+)\\}'))?.[1] || '';
  assert.match(rule('abstract-summary-assistance'), /min-width:\s*0/);
  assert.match(rule('abstract-summary-preview'), /min-width:\s*0/);
  assert.match(rule('abstract-summary-text'), /overflow-wrap:\s*anywhere/);
  assert.match(rule('abstract-summary-actions'), /flex-wrap:\s*wrap/);
  for (const name of ['abstract-summary-assistance', 'abstract-summary-preview', 'abstract-summary-text', 'abstract-summary-actions']) {
    assert.doesNotMatch(rule(name), /(?:^|;)\s*(?:width|min-width):\s*[1-9]\d*px/);
  }
  const shared = fs.readFileSync(require.resolve('../src/index.css'), 'utf8');
  assert.match(shared, /\.submit-field textarea,[\s\S]*?\{\s*width:\s*100%;\s*min-width:\s*0;/);
});
