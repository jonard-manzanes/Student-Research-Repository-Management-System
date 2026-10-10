const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
require.extensions['.css'] = () => {};
const React = require('react');
const Module = require('node:module');
const auth = require('../src/hooks/useAuth.ts');
const originalLoad = Module._load;
Module._load = function(request, ...args) {
  if (request === 'react-router') return { ...originalLoad.call(this, request, ...args), useSearchParams: () => [new URLSearchParams(), () => {}] };
  return originalLoad.call(this, request, ...args);
};
const Page = require('../src/pages/student/Submit_Manuscript.tsx').default;
Module._load = originalLoad;
const options = {
  student: { id: 17, department_id: 6, program_id: 7 },
  students: [{ id: 17, first_name: 'Signed-in', last_name: 'Student' }, { id: 18, first_name: 'Second', last_name: 'Author' }],
  departments: [{ id: 6, name: 'Recorded department' }], programs: [{ id: 7, department_id: 6, name: 'Recorded program', code: 'TEST' }],
  advisers: [
    { id: 201, first_name: 'Same', last_name: 'Program', department_id: 6, program_id: 7 },
    { id: 202, first_name: 'Other', last_name: 'Program', department_id: 6, program_id: 8 },
    { id: 203, first_name: 'Other', last_name: 'Department', department_id: 9, program_id: 9 },
  ],
};
function find(tree, predicate) {
  if (!React.isValidElement(tree)) return undefined;
  if (predicate(tree)) return tree;
  for (const child of React.Children.toArray(tree.props.children)) { const match = find(child, predicate); if (match) return match; }
}
function withPage(settings, run) {
  const originals = { auth: auth.useAuth, state: React.useState, ref: React.useRef, effect: React.useEffect };
  auth.useAuth = () => ({ token: 'selection-test', user: { id: 17, first_name: 'Signed-in', last_name: 'Student' } });
  const state = [];
  Object.assign(state, { 6: '7', 7: '6', 8: '202', 9: settings });
  let index = 0;
  React.useState = initial => {
    const slot = index++;
    if (!(slot in state)) state[slot] = typeof initial === 'function' ? initial() : initial;
    return [state[slot], update => { state[slot] = typeof update === 'function' ? update(state[slot]) : update; }];
  };
  React.useRef = () => ({ current: null });
  React.useEffect = () => {};
  const render = () => { index = 0; return Page(); };
  try { run(render, state); }
  finally { auth.useAuth = originals.auth; React.useState = originals.state; React.useRef = originals.ref; React.useEffect = originals.effect; }
}
test('Author 1 uses authenticated identity and is read-only; coauthors cannot duplicate or replace it', () => {
  withPage(options, (render, state) => {
    const primary = find(render(), element => element.props.id === 'author-1');
    assert.equal(primary.type, 'input');
    assert.equal(primary.props.value, 'Signed-in Student');
    assert.equal(primary.props.readOnly, true);
    assert.deepEqual(state[3], [{ id: 1, userId: '17' }]);
    assert.equal(find(render(), element => element.props['aria-label'] === 'Remove author 1').props.disabled, true);
    find(render(), element => element.props.className === 'add-author-button').props.onClick();
    const second = find(render(), element => element.props.id === 'author-2');
    assert.equal(second.type, 'select');
    assert.equal(find(second, element => element.type === 'option' && element.props.value === 17).props.disabled, true);
    second.props.onChange({ target: { value: '17' } });
    assert.equal(state[3][1].userId, '');
    second.props.onChange({ target: { value: '18' } });
    assert.deepEqual(state[3].map(author => author.userId), ['17', '18']);
  });
});
test('advisers use profile department regardless of selected program and retain actual user IDs', () => {
  withPage(options, (render, state) => {
    const select = find(render(), element => element.props.id === 'manuscript-adviser');
    assert.equal(select.props.disabled, false);
    assert.deepEqual(select.props.children[1].map(element => element.props.value), [201, 202]);
    assert.deepEqual(select.props.children[1][1].props.children, ['Other', ' ', 'Program']);
    find(render(), element => element.props.id === 'manuscript-program').props.onChange({ target: { value: '8' } });
    assert.equal(state[8], '202');
    state[7] = '9'; // Changing a form department cannot broaden the API profile's adviser scope.
    assert.deepEqual(find(render(), element => element.props.id === 'manuscript-adviser').props.children[1].map(element => element.props.value), [201, 202]);
  });
});
test('missing department and empty departmental adviser lists have explicit disabled states', () => {
  withPage({ ...options, student: { ...options.student, department_id: null } }, render => {
    const select = find(render(), element => element.props.id === 'manuscript-adviser');
    assert.equal(select.props.disabled, true);
    assert.match(select.props.children[0].props.children, /Your department is not available/);
    assert.deepEqual(select.props.children[1], []);
  });
  withPage({ ...options, advisers: [] }, render => {
    const select = find(render(), element => element.props.id === 'manuscript-adviser');
    assert.equal(select.props.disabled, true);
    assert.equal(select.props.children[0].props.children, 'No advisers available in your department.');
  });
});
