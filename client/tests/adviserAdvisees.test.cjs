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
const { filterAdviserAdvisees, groupAdviserAdvisees, filterAdviserResearchGroups } = require('../src/utils/adviserAdvisees.ts');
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
  for (const text of ['My Advisees', 'View your assigned students and their manuscript progress.', '3 assigned students', '2 research groups', 'Assigned Author', 'Group Author', 'Actual Program', 'Energy study', 'Climate study', 'Research Members', 'Latest version: v2', 'No manuscripts yet.']) assert.ok(markup.includes(text), text);
  assert.doesNotMatch(markup, /Lead author|advisee-lead/);
  assert.ok(markup.includes('href="/adviser/reviews/101"'));
  assert.ok(markup.includes('href="/adviser/reviews/102"'));
  assert.equal((markup.match(/href="\/adviser\/reviews\/101"/g) || []).length, 1);
  assert.equal((markup.match(/Energy study/g) || []).length, 1);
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
  assert.match(markup, />Author/);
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

test('grouping deduplicates manuscripts and members while search retains the full group', () => {
  const groups = groupAdviserAdvisees([...students, students[0]]);
  assert.deepEqual(groups.map(group => group.id), [101, 102]);
  assert.deepEqual(groups[0].members.map(member => member.id), [1, 2]);
  assert.equal(groups[0].members[0].author_role, 'lead');
  assert.equal(groups[0].program_name, 'Actual Program');
  assert.deepEqual(filterAdviserResearchGroups(groups, 'group author', 'under_adviser_review')[0].members.map(member => member.id), [1, 2]);
  assert.deepEqual(filterAdviserResearchGroups(groups, 'energy', 'revision_required'), []);
  assert.equal(filterAdviserResearchGroups(groups, ' CLIMATE ', 'all').length, 1);
  assert.equal(filterAdviserResearchGroups(groups, '', 'none').length, 0);
  const sameTitle = groupAdviserAdvisees([{ ...students[0], manuscripts: students[0].manuscripts.map(m => ({ ...m, title: 'Same title' })) }]);
  assert.equal(sameTitle.length, 2);
});

test('missing and conflicting metadata is unavailable without inferring a member program', () => {
  const missingStudent = { ...students[1], manuscripts: [{ ...students[1].manuscripts[0], title: '', latest_version: null }] };
  const missing = groupAdviserAdvisees([missingStudent])[0];
  assert.equal(missing.title, null);
  assert.equal(missing.latest_version, null);
  assert.equal(missing.program_name, null);
  const conflicting = groupAdviserAdvisees([students[0], { ...students[1], manuscripts: [{ ...students[1].manuscripts[0], status: 'approved', latest_version: 4 }] }])[0];
  assert.equal(conflicting.status, null);
  assert.equal(conflicting.latest_version, null);
  const markup = render({ total: 1, students: [missingStudent] });
  for (const text of ['Manuscript title unavailable', 'Program unavailable', 'Latest version unavailable']) assert.ok(markup.includes(text));
});
