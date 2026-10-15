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
const assignments = require('../src/components/workspace/AdviserAssignmentManagement.tsx');
const Advisees = require('../src/pages/adviser/My_Advices.tsx').default;
const { filterAssignedStudents, collectAssignedManuscripts, filterAssignedManuscripts, groupAssignedStudents } = require('../src/utils/adviserAdvisees.ts');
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
  const originalManagement = assignments.AdviserAssignmentManagement;
  assignments.AdviserAssignmentManagement = () => null; // Assignment controls have their own resource/tests.
  resources.useStudentResource = () => ({ data, isLoading: false, error: '', refresh() {}, ...resource });
  try { return renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [path] },
    React.createElement(AuthContext.Provider, { value: { token: 'adviser-token' } },
      React.createElement(Routes, null, React.createElement(Route, { path: '/adviser/advisees/:studentId?', element: React.createElement(Advisees) }))))); }
  finally { resources.useStudentResource = original; assignments.AdviserAssignmentManagement = originalManagement; }
}
test('My Advisees lists assigned students with initials, name, program and manuscript titles only', () => {
  const markup = render();
  for (const text of ['My Advisees', '3 assigned students', 'Assigned Author', 'Group Author', 'Empty Author', 'Actual Program', 'Another Program', 'Program unavailable', '>AA<', '>GA<', '>EA<']) assert.ok(markup.includes(text), text);
  assert.equal((markup.match(/class="advisee-row"/g) || []).length, 3);
  // Titles only, newest first, as plain text: no statuses, versions, deadlines or review links.
  assert.equal((markup.match(/class="advisee-manuscript-title" title="Energy study"/g) || []).length, 2);
  assert.ok(markup.includes('>Climate study<') && markup.includes('>No manuscript yet<'));
  assert.doesNotMatch(markup, /status-badge|Revision due|>v2<|\/adviser\/reviews|<a /i);
  assert.doesNotMatch(markup, />Approve<|>Request revision<|<select/);
});

test('former associations are excluded and long names stay intact', () => {
  const longName = 'Maria Concepcion Dela Cruz Villanueva-Santiago';
  const markup = render({ total: 2, students: [
    { id: 4, name: longName, program_name: 'Bachelor of Science in Information Technology', is_assigned: true, manuscripts: [] },
    { id: 5, name: 'Former Advisee', program_name: 'Program', is_assigned: false, manuscripts: [{ id: 202, title: 'Old study', status: 'approved', latest_version: 1, author_role: 'lead' }] },
  ] });
  assert.ok(markup.includes(longName));
  assert.match(markup, /1 assigned student</);
  assert.doesNotMatch(markup, /Former Advisee|Old study|Previous association/);
});

test('roster search matches name or program among assigned students only', () => {
  const roster = [...students, { id: 6, name: 'Former Advisee', program_name: 'Actual Program', is_assigned: false, manuscripts: [] }];
  assert.deepEqual(filterAssignedStudents(roster, ' ACTUAL ').map(student => student.id), [1]);
  assert.deepEqual(filterAssignedStudents(roster, 'group').map(student => student.id), [2]);
  assert.deepEqual(filterAssignedStudents(roster, 'energy'), [], 'manuscript titles are not searched');
  assert.deepEqual(filterAssignedStudents(roster, '').map(student => student.id), [1, 2, 3]);
});
test('student totals use identities rather than repeated memberships', () => {
  const markup = render({ total: 999, students: [...students, students[0]] });
  assert.match(markup, /3 assigned students/);
  assert.doesNotMatch(markup, /999 assigned students/);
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

test('manuscript associations deduplicate authors and search retains all authors', () => {
  const groups = collectAssignedManuscripts([...students, students[0]]);
  assert.deepEqual(groups.map(group => group.id), [101, 102]);
  assert.deepEqual(groups[0].members.map(member => member.id), [1, 2]);
  assert.equal(groups[0].members[0].author_role, 'lead');
  assert.equal(groups[0].program_name, 'Actual Program');
  assert.deepEqual(filterAssignedManuscripts(groups, 'group author', 'under_adviser_review')[0].members.map(member => member.id), [1, 2]);
  assert.deepEqual(filterAssignedManuscripts(groups, 'energy', 'revision_required'), []);
  assert.equal(filterAssignedManuscripts(groups, ' CLIMATE ', 'all').length, 1);
  assert.equal(filterAssignedManuscripts(groups, '', 'none').length, 0);
  const sameTitle = collectAssignedManuscripts([{ ...students[0], manuscripts: students[0].manuscripts.map(m => ({ ...m, title: 'Same title' })) }]);
  assert.equal(sameTitle.length, 2);
});

test('missing and conflicting metadata is unavailable without inferring a member program', () => {
  const missingStudent = { ...students[1], manuscripts: [{ ...students[1].manuscripts[0], title: '', latest_version: null }] };
  const missing = collectAssignedManuscripts([missingStudent])[0];
  assert.equal(missing.title, null);
  assert.equal(missing.latest_version, null);
  assert.equal(missing.program_name, null);
  const conflicting = collectAssignedManuscripts([students[0], { ...students[1], manuscripts: [{ ...students[1].manuscripts[0], status: 'approved', latest_version: 4 }] }])[0];
  assert.equal(conflicting.status, null);
  assert.equal(conflicting.latest_version, null);
});

 test('student grouping merges repeated IDs and manuscript associations without mutating source data', () => {
  const grouped = groupAssignedStudents([...students, { ...students[0], manuscripts: [students[0].manuscripts[0]] }]);
  assert.equal(grouped.length, 3);
  assert.deepEqual(grouped[0].manuscripts.map(m => m.id), [101,102]);
  assert.equal(students[0].manuscripts.length, 2);
});


