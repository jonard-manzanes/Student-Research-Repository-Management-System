const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
require.extensions['.css'] = () => {};
for (const ext of ['.jpg', '.png']) require.extensions[ext] = (module, filename) => { module.exports = filename; };
const React = require('react');
const Page = require('../src/pages/ForgotPasswordPage.tsx').default;
const { validateNewPassword } = require('../src/auth/passwordValidation.ts');
const Layout = require('../src/components/AccountRecoveryLayout.tsx').default;

// Expands the shared layout so its children are searchable in the rendered tree.
function find(tree, predicate) {
  if (!React.isValidElement(tree)) return;
  if (tree.type === Layout) tree = Layout(tree.props);
  if (predicate(tree)) return tree;
  for (const child of React.Children.toArray(tree.props.children)) { const match = find(child, predicate); if (match) return match; }
}

test('forgot password validates email, requests a reset link and shows a neutral confirmation', async () => {
  const original = { state: React.useState, fetch: global.fetch };
  const states = []; let index = 0; const requests = [];
  React.useState = initial => { const i = index++; if (!(i in states)) states[i] = initial;
    return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; };
  global.fetch = async (url, init) => { requests.push({ url, body: JSON.parse(init.body) });
    return { ok: true, json: async () => ({ success: true, message: 'sent' }) }; };
  const render = () => { index = 0; return Page(); };
  const enter = email => find(render(), n => n.props.id === 'recovery-email').props.onChange({ target: { value: email } });
  const submit = () => find(render(), n => n.type === 'form').props.onSubmit({ preventDefault() {} });
  try {
    enter('student@example.com'); await submit();
    assert(find(render(), n => n.props.role === 'alert'));
    assert.equal(requests.length, 0);
    enter(' student@evsu.edu.ph '); await submit();
    assert.equal(requests.length, 1);
    assert.match(requests[0].url, /\/api\/auth\/forgot-password$/);
    assert.deepEqual(requests[0].body, { email: 'student@evsu.edu.ph' });
    assert(find(render(), n => n.props.children === 'student@evsu.edu.ph'));
    assert(find(render(), n => n.props.to === '/login'));
    find(render(), n => n.props.children === 'Use a different email').props.onClick();
    assert(find(render(), n => n.props.id === 'recovery-email'));
  } finally { React.useState = original.state; global.fetch = original.fetch; }
});

test('forgot password shows backend errors', async () => {
  const original = { state: React.useState, fetch: global.fetch };
  const states = []; let index = 0;
  React.useState = initial => { const i = index++; if (!(i in states)) states[i] = initial;
    return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; };
  global.fetch = async () => ({ ok: false, json: async () => ({ success: false, message: 'An internal server error occurred' }) });
  const render = () => { index = 0; return Page(); };
  try {
    find(render(), n => n.props.id === 'recovery-email').props.onChange({ target: { value: 'student@evsu.edu.ph' } });
    await find(render(), n => n.type === 'form').props.onSubmit({ preventDefault() {} });
    assert(find(render(), n => n.props.role === 'alert' && n.props.children === 'An internal server error occurred'));
  } finally { React.useState = original.state; global.fetch = original.fetch; }
});

test('new password must meet complexity, fit the byte limit and match its confirmation', () => {
  assert.equal(validateNewPassword('Password123!', 'Password123!'), '');
  assert.match(validateNewPassword('short', 'short'), /8 and 72/);
  assert.match(validateNewPassword('é'.repeat(37), 'é'.repeat(37)), /8 and 72/);
  assert.match(validateNewPassword('password123', 'password123'), /uppercase/);
  assert.match(validateNewPassword('Password123', 'Password123'), /special character/);
  assert.equal(validateNewPassword('Password123!', 'Password123?'), 'Passwords do not match.');
});
