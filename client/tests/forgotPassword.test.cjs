const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
require.extensions['.css'] = () => {};
require.extensions['.jpg'] = (module, filename) => { module.exports = filename; };
const React = require('react');
const Page = require('../src/pages/ForgotPasswordPage.tsx').default;
function find(tree, predicate) {
  if (!React.isValidElement(tree)) return;
  if (predicate(tree)) return tree;
  for (const child of React.Children.toArray(tree.props.children)) { const match = find(child, predicate); if (match) return match; }
}
test('recovery validates email, explains unavailable email resets and makes no backend call', () => {
  const original = { state: React.useState, fetch: global.fetch };
  const states = []; let index = 0, requests = 0;
  React.useState = initial => { const i = index++; if (!(i in states)) states[i] = initial;
    return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; };
  global.fetch = async () => { requests++; throw new Error('Recovery must remain frontend-only'); };
  const render = () => { index = 0; return Page(); };
  const enter = email => find(render(), n => n.props.id === 'recovery-email').props.onChange({ target: { value: email } });
  const submit = () => find(render(), n => n.type === 'form').props.onSubmit({ preventDefault() {} });
  try {
    enter('student@example.com'); submit();
    assert(find(render(), n => n.props.role === 'alert'));
    enter('student@evsu.edu.ph'); submit();
    assert(find(render(), n => n.props.children === 'Recovery assistance'));
    assert(find(render(), n => n.props.children === 'Online password recovery is not available yet. No reset email has been sent.'));
    assert(find(render(), n => n.props.to === '/login'));
    find(render(), n => n.props.children === 'Use a different email').props.onClick();
    assert(find(render(), n => n.props.id === 'recovery-email'));
    assert.equal(requests, 0);
  } finally { React.useState = original.state; global.fetch = original.fetch; }
});
