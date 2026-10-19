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
const assignmentHook = require('../src/hooks/useAdviserAssignment.ts');
const originalLoad = Module._load;
Module._load = function(request, ...args) {
  if (request === 'react-router') return { ...originalLoad.call(this, request, ...args), useSearchParams: () => [new URLSearchParams(), () => {}] };
  return originalLoad.call(this, request, ...args);
};
const Page = require('../src/pages/student/Submit_Manuscript.tsx').default;
Module._load = originalLoad;
const options = {
  adviserAssignment: { status: 'assigned', canSubmit: true, request: null, assignment: { id: 11, student_id: 17, adviser_id: 202, adviser_name: 'Other Program', department_id: 6, department_name: 'Recorded department' } },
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
  const originals = { auth: auth.useAuth, state: React.useState, ref: React.useRef, effect: React.useEffect, assignment: assignmentHook.useAdviserAssignment };
  auth.useAuth = () => ({ token: 'selection-test', user: { id: 17, first_name: 'Signed-in', last_name: 'Student' } });
  const state = [];
  Object.assign(state, { 6: settings });
  assignmentHook.useAdviserAssignment = () => ({ data: settings.adviserAssignment, error: '', isLoading: false, refresh() {} });
  let index = 0;
  React.useState = initial => {
    const slot = index++;
    if (!(slot in state)) state[slot] = typeof initial === 'function' ? initial() : initial;
    return [state[slot], update => { state[slot] = typeof update === 'function' ? update(state[slot]) : update; }];
  };
  React.useRef = initial => ({ current: initial });
  React.useEffect = () => {};
  const render = () => { index = 0; return Page(); };
  const restore = () => { auth.useAuth = originals.auth; React.useState = originals.state; React.useRef = originals.ref; React.useEffect = originals.effect; assignmentHook.useAdviserAssignment = originals.assignment; };
  try {
    const result = run(render, state);
    if (result?.then) return result.finally(restore);
    restore();
  } catch (error) { restore(); throw error; }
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

test('submission requires a nonblank abstract and at least one added keyword', () => {
  withPage(options, (render, state) => {
    state[0] = 'manuscript.pdf';
    state[5] = 'Research title';
    state[10] = '   ';
    const submit = () => find(render(), element => element.type === 'form').props.onSubmit({ preventDefault() {} });
    submit();
    assert.match(state[13].abstract, /abstract/);
    assert.match(state[13].keywords, /keyword/);
    assert.equal(find(render(), element => element.props.title === 'Submit Manuscript?').props.open, false);
    find(render(), element => element.props.id === 'manuscript-abstract').props.onChange({ target: { value: 'Original research abstract.' } });
    submit();
    assert.equal(state[13].abstract, undefined);
    assert.match(state[13].keywords, /keyword/);
    state[9] = 'Digital preservation';
    find(render(), element => element.props.children === 'Add keyword').props.onClick();
    assert.equal(state[13].keywords, undefined);
    submit();
    assert.deepEqual(state[13], {});
    assert.equal(find(render(), element => element.props.title === 'Submit Manuscript?').props.open, true);
  });
});
test('academic assignments and the approved adviser are read-only, including different programs in one department', () => {
  withPage(options, render => {
    const tree = render();
    assert.equal(find(tree, element => element.props.id === 'manuscript-program'), undefined);
    assert.equal(find(tree, element => element.props.id === 'manuscript-department'), undefined);
    assert(find(tree, element => element.props.className === 'submit-academic-value' && element.props.children === 'TEST - Recorded program'));
    assert(find(tree, element => element.props.className === 'submit-academic-value' && element.props.children === 'Recorded department'));
    const input = find(tree, element => element.props.id === 'manuscript-adviser');
    assert.equal(input.type, 'input');
    assert.equal(input.props.readOnly, true);
    assert.equal(input.props.value, 'Other Program');
    assert.equal(input.props.onChange, undefined);
  });
});
test('unassigned students can join through a modal while pending students cannot request again or submit', () => {
  withPage({ ...options, adviserAssignment: { status: 'unassigned', assignment: null, request: null, canSubmit: false } }, render => {
    const tree = render();
    assert.equal(find(tree, element => element.props.id === 'manuscript-adviser').props.value, 'No research adviser assigned.');
    assert(find(tree, element => element.props.children === 'Join Adviser'));
    assert.equal(find(tree, element => element.props.type === 'submit').props.disabled, true);
  });
  withPage({ ...options, adviserAssignment: { status: 'pending', assignment: null, request: { adviser_name: 'Pending Adviser' }, canSubmit: false } }, render => {
    const tree = render();
    assert.equal(find(tree, element => element.props.id === 'manuscript-adviser').props.value, 'Awaiting adviser approval.');
    assert.equal(find(tree, element => element.props.children === 'Join Adviser'), undefined);
    assert.equal(find(tree, element => element.props.type === 'submit').props.disabled, true);
  });
});

test('missing program or inconsistent academic relationship blocks submission with an administrator message', () => {
  for (const settings of [
    { ...options, student: { ...options.student, program_id: null } },
    { ...options, programs: [{ ...options.programs[0], department_id: 9 }] },
  ]) withPage(settings, render => {
    const tree = render();
    assert.match(find(tree, element => element.props.role === 'alert').props.children, /Contact the administrator/);
    assert.equal(find(tree, element => element.props.type === 'submit').props.disabled, true);
    assert.equal(find(tree, element => element.props.id === 'manuscript-adviser').props.readOnly, true);
  });
});

test('draft save automatically sends profile IDs and clearing the form retains academic information', async () => {
  const service = require('../src/services/manuscriptService.ts');
  const original = service.saveManuscriptDraft;
  let captured;
  service.saveManuscriptDraft = async input => { captured = input; return { success: true }; };
  try {
    await withPage(options, async (render, state) => {
      state[5] = 'Profile draft';
      const actions = find(render(), element => element.props.className === 'submit-actions');
      const save = find(actions, element => element.props.children === 'Save as Draft');
      await save.props.onClick();
      assert.equal(captured.programId, 7);
      assert.equal(captured.departmentId, 6);
      assert.equal(captured.adviserId, 202);
      assert.deepEqual(captured.authorIds, [17]);
      assert(find(render(), element => element.props.className === 'submit-academic-value' && element.props.children === 'Recorded department'));
    });
  } finally { service.saveManuscriptDraft = original; }
});

test('original abstract stays editable and saves student revisions without a summary action', async () => {
  const service = require('../src/services/manuscriptService.ts');
  const original = service.saveManuscriptDraft;
  let captured;
  service.saveManuscriptDraft = async input => { captured = input; return { success: true }; };
  try {
    await withPage(options, async (render, state) => {
      state[5] = 'Research title';
      const abstract = find(render(), element => element.props.id === 'manuscript-abstract');
      assert.equal(find(render(), element => element.props.children === 'Suggest Summary'), undefined);
      abstract.props.onChange({ target: { value: 'Original PDF abstract edited by the student.' } });
      const actions = find(render(), element => element.props.className === 'submit-actions');
      await find(actions, element => element.props.children === 'Save as Draft').props.onClick();
      assert.equal(captured.abstract, 'Original PDF abstract edited by the student.');
      assert.equal(captured.title, 'Research title');
    });
  } finally { service.saveManuscriptDraft = original; }
});
