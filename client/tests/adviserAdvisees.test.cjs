const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, filename);
};
require.extensions['.css'] = () => {};
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { MemoryRouter, Routes, Route } = require('react-router');
const { AuthContext } = require('../src/contexts/AuthContextStore.ts');
const resources = require('../src/hooks/useStudentResource.ts');
const Advisees = require('../src/pages/adviser/My_Advices.tsx').default;
const { filterAdviserAdvisees } = require('../src/utils/adviserAdvisees.ts');
const api = require('../src/services/adviserReviewService.ts');
const originalFetch = global.fetch;
const originalWindow = global.window;
afterEach(() => { global.fetch = originalFetch; global.window = originalWindow; });

const students = [
  { id: 1, name: 'Assigned Author', program_name: 'Actual Program', department_name: 'Engineering', manuscripts: [
    { id: 101, title: 'Energy study', status: 'under_adviser_review', latest_version: 2, author_role: 'lead' },
    { id: 102, title: 'Climate study', status: 'revision_required', latest_version: 1, author_role: 'member' },
  ] },
  { id: 2, name: 'Group Author', program_name: 'Another Program', manuscripts: [
    { id: 101, title: 'Energy study', status: 'under_adviser_review', latest_version: 2, author_role: 'member' },
  ] },
  { id: 3, name: 'Empty Author', program_name: null, manuscripts: [] },
];
function render(data = { total: students.length, students }, path = '/adviser/advisees', resource = {}) {
  const original = resources.useStudentResource;
  resources.useStudentResource = () => ({ data, isLoading: false, error: '', refresh() {}, ...resource });
  try { return renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [path] },
    React.createElement(AuthContext.Provider, { value: { token: 'adviser-token' } },
      React.createElement(Routes, null, React.createElement(Route, { path: '/adviser/advisees/:studentId?', element: React.createElement(Advisees) }))))); }
  finally { resources.useStudentResource = original; }
}
test('My Advisees renders real student/manuscript associations without duplicate action buttons', () => {
  const markup = render();
  for (const text of ['My Advisees', 'View your assigned students and their manuscript progress.', '3 assigned students', 'Assigned Author', 'Group Author', 'Actual Program', 'Energy study', 'Climate study', 'Research group member', 'Latest version: v2', 'No manuscripts yet.']) assert.ok(markup.includes(text), text);
  assert.ok(markup.includes('href="/adviser/reviews/101"'));
  assert.ok(markup.includes('href="/adviser/advisees/1#manuscript-102"'));
  assert.doesNotMatch(markup, /View manuscript|Jane Student|Noah Santos|Claire Lim/);
});
test('search and status match the same manuscript and preserve distinct student counts', () => {
  assert.deepEqual(filterAdviserAdvisees(students, ' ENERGY ', 'all').map(student => student.id), [1,2]);
  const revision = filterAdviserAdvisees(students, 'assigned', 'revision_required');
  assert.deepEqual(revision.map(student => student.id), [1]);
  assert.deepEqual(revision[0].manuscripts.map(manuscript => manuscript.id), [102]);
  assert.deepEqual(filterAdviserAdvisees(students, 'energy', 'revision_required'), []);
  assert.deepEqual(filterAdviserAdvisees(students, '', 'none').map(student => student.id), [3]);
  assert.deepEqual(filterAdviserAdvisees(students, 'empty', 'all').map(student => student.id), [3]);
  assert.equal(students[0].manuscripts.length, 2, 'filtering does not mutate records');
});
test('student detail routes display only the selected assigned student or unavailable state', () => {
  const markup = render(undefined, '/adviser/advisees/1#manuscript-102');
  assert.match(markup, /Advisee details/);
  assert.match(markup, /Assigned Author/);
  assert.match(markup, /Engineering/);
  assert.doesNotMatch(markup, /Group Author|Empty Author/);
  assert.match(render(undefined, '/adviser/advisees/999'), /Student unavailable/);
});
test('advisee loading, error and empty states do not invent student records', () => {
  assert.match(render(null, '/adviser/advisees', { isLoading: true }), /Loading your assigned students/);
  const error = render(null, '/adviser/advisees', { error: 'Access denied' });
  assert.match(error, /Access denied/);
  assert.match(error, /Try again/);
  assert.doesNotMatch(error, /Assigned Author/);
  assert.match(render({ total: 0, students: [] }), /No assigned students/);
});
test('advisee service sends one authenticated cancellable request without a supplied adviser identity', async () => {
  let calls = 0;
  const controller = new AbortController();
  global.fetch = async (url, options) => {
    calls++;
    assert.equal(new URL(url).pathname, '/api/adviser/advisees');
    assert.equal(new URL(url).search, '');
    assert.equal(options.headers.Authorization, 'Bearer adviser-token');
    assert.equal(options.signal, controller.signal);
    assert.equal(options.cache, 'no-store');
    return new Response(JSON.stringify({ success: true, data: { total: 3, students } }));
  };
  assert.deepEqual(await api.getAdviserAdvisees('adviser-token', controller.signal), { total: 3, students });
  assert.equal(calls, 1);
  await assert.rejects(api.getAdviserAdvisees(null), /session/);
});
