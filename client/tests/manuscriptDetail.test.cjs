const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, filename) => {
    const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    module._compile(compiled, filename);
  };
}
require.extensions['.css'] = () => {};
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { MemoryRouter, Routes, Route } = require('react-router');
const { AuthContext } = require('../src/contexts/AuthContextStore.ts');
const resources = require('../src/hooks/useStudentResource.ts');
const Detail = require('../src/pages/student/Manuscript_Detail.tsx').default;
const { getManuscriptVersions, getManuscriptDetailTab, getRevisionDeadline } = require('../src/utils/manuscriptDetail.ts');
const { ManuscriptFeedback } = require('../src/components/student/ManuscriptFeedback.tsx');
const manuscript = {
  id: 101, title: 'The complete manuscript title', status: 'revision_required', current_version: 2,
  submitted_at: '2026-10-01', updated_at: '2026-10-09', adviser_name: 'Assigned Adviser',
  department_name: 'Engineering', program_name: 'Electrical Engineering', permissions: { canEditDraft: false },
  members: [{ id: 1, first_name: 'Student', last_name: 'Author', is_lead: 1 }],
  file_name: 'latest.pdf', abstract: null, keywords: ' ',
  versions: [
    { id: 1, version_number: 1, file_name: 'original.pdf', status: 'submitted', created_at: '2026-10-01', change_summary: null },
    { id: 2, version_number: 2, file_name: 'latest.pdf', status: 'revision_required', created_at: '2026-10-08', change_summary: 'Methods updated' },
  ],
  reviews: [{ id: 10, reviewer_role: 'adviser', reviewer_name: 'Recorded Adviser', version_number: 1, decision: 'revision_required', remarks: 'Historical feedback remains available.', reviewed_at: '2026-10-02', created_at: '2026-10-02' }],
  revisions: [{ id: 20, reviewer_role: 'adviser', remarks: 'Detailed feedback belongs in its tab.', created_at: '2026-10-09', due_date: '2026-10-16', status: 'pending' }],
};
function renderDetail(hash = '', value = manuscript, resource = {}) {
  const original = resources.useStudentResource;
  resources.useStudentResource = () => ({ data: value, error: '', isLoading: false, refresh() {}, ...resource });
  try {
    return renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: ['/student/manuscripts/101' + hash] },
      React.createElement(AuthContext.Provider, { value: { token: 'student-token' } },
        React.createElement(Routes, null, React.createElement(Route, { path: '/student/manuscripts/:id', element: React.createElement(Detail) })))));
  } finally { resources.useStudentResource = original; }
}
test('details use full title, breadcrumbs, three accessible tabs and one header deadline', () => {
  const markup = renderDetail();
  assert.match(markup, /<h1>The complete manuscript title<\/h1>/);
  assert.match(markup, /aria-label="Breadcrumb"/);
  assert.match(markup, /href="\/student\/manuscripts"[^>]*>My Manuscripts/);
  assert.doesNotMatch(markup, /Back to manuscripts|manuscript-action-required/);
  assert.equal((markup.match(/role="tab"/g) || []).length, 3);
  assert.equal((markup.match(/role="tabpanel"/g) || []).length, 3);
  assert.match(markup, /id="manuscript-tab-overview"[^>]*aria-selected="true"[^>]*tabindex="0"/);
  assert.match(markup, /id="manuscript-tab-feedback"[^>]*aria-selected="false"[^>]*tabindex="-1"/);
  const header = markup.slice(0, markup.indexOf('role="tablist"'));
  assert.match(header, /Review stage: Adviser revisions/);
  assert.match(header, /Latest version: v2/);
  assert.equal((header.match(/Due Oct 16, 2026/g) || []).length, 1);
  const overview = markup.slice(markup.indexOf('<section id="manuscript-overview"'), markup.indexOf('<section id="revision-requests"'));
  assert.match(overview, /Latest revision request/);
  assert.doesNotMatch(overview, /Detailed feedback belongs in its tab|Latest version|Last updated|Review stage:|Due Oct 16/);
  assert.match(overview, /Original submission/);
  assert.doesNotMatch(header, /Review manuscript information|Edit and submit draft/);
  assert.equal((markup.match(/Due Oct 16, 2026/g) || []).length, 1);
  assert.match(overview, /No abstract provided/);
  assert.match(overview, /No keywords provided/);
});
test('legacy deep links select the corresponding panel and keep hidden panels out of keyboard navigation', () => {
  for (const [hash, key, panel] of [['#revision-requests', 'feedback', 'revision-requests'], ['#feedback-revisions', 'feedback', 'revision-requests'], ['#version-history', 'versions', 'version-history'], ['#manuscript-pdf-actions', 'overview', 'manuscript-overview']]) {
    const markup = renderDetail(hash);
    assert.match(markup, new RegExp('id="manuscript-tab-' + key + '"[^>]*aria-selected="true"[^>]*tabindex="0"'));
    const selectedPanel = markup.match(new RegExp('<section id="' + panel + '"[^>]*>'))[0];
    assert.doesNotMatch(selectedPanel, /hidden=/);
    assert.equal((markup.match(/role="tabpanel"[^>]*hidden=""/g) || []).length, 2);
    assert.equal(getManuscriptDetailTab(hash), key);
  }
});
test('versions sort newest first without mutation and expose file actions only for the latest version', () => {
  assert.deepEqual(getManuscriptVersions(manuscript).map(version => version.version_number), [2, 1]);
  assert.deepEqual(manuscript.versions.map(version => version.version_number), [1, 2]);
  const markup = renderDetail('#version-history');
  const versions = markup.slice(markup.indexOf('<section id="version-history"'));
  assert.ok(versions.indexOf('Version 2') < versions.indexOf('Version 1'));
  assert.equal((versions.match(/Download PDF/g) || []).length, 1);
  assert.equal((versions.match(/>Preview PDF</g) || []).length, 1);
  assert.match(versions, /Preview and download are unavailable for previous versions/);
  const ids = [...markup.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'PDF controls and tab panels have unique IDs');
});
test('revision submission stays explicitly unavailable and historical feedback is retained', () => {
  const markup = renderDetail('#revision-requests');
  assert.doesNotMatch(markup, /Submit Revised Manuscript/);
  assert.match(markup, /Revised manuscript submission is not available yet/);
  assert.match(markup, /Historical feedback remains available/);
  assert.match(markup, /Version 1/);
  assert.match(markup, /Detailed feedback belongs in its tab/);
  const resolved = { ...manuscript, status: 'under_adviser_review', revisions: [{ ...manuscript.revisions[0], status: 'resolved' }] };
  const changed = renderDetail('', resolved);
  assert.doesNotMatch(changed, /Latest revision request|Submit Revised Manuscript/);
  assert.match(changed, /Historical feedback remains available/);
});
test('deadline labels use real calendar dates and urgency changes with today', () => {
  const today = new Date(2026, 9, 9, 15);
  assert.equal(getRevisionDeadline('2026-10-08', today).tone, 'danger');
  assert.equal(getRevisionDeadline('2026-10-08', today).remaining, '1 day overdue');
  assert.equal(getRevisionDeadline('2026-10-09', today).remaining, 'Due today');
  assert.equal(getRevisionDeadline('2026-10-12', today).tone, 'warning');
  assert.equal(getRevisionDeadline('2026-10-16', today).tone, 'normal');
  for (const value of [null, '', 'invalid', '2026-02-30']) assert.equal(getRevisionDeadline(value, today), null);
  const markup = renderToStaticMarkup(React.createElement(ManuscriptFeedback, { manuscript: { ...manuscript, revisions: [{ ...manuscript.revisions[0], due_date: '2026-10-08' }] }, today }));
  assert.match(markup, /Revision overdue/);
  assert.match(markup, /1 day overdue/);
  assert.equal(manuscript.revisions[0].status, 'pending');
});
test('permission-aware draft editing and loading and error states remain available', () => {
  assert.match(renderDetail('', { ...manuscript, status: 'draft', permissions: { canEditDraft: true } }), /href="\/student\/submit\?draft=101"/);
  assert.doesNotMatch(renderDetail('', { ...manuscript, status: 'draft' }), /Edit and submit draft/);
  assert.match(renderDetail('', null, { isLoading: true }), /Loading manuscript details/);
  assert.match(renderDetail('', null, { error: 'Access denied' }), /Access denied/);
  assert.match(renderDetail('', null, { error: 'Access denied' }), /Try again/);
});

test('current deadline has one location while older feedback keeps contextual deadlines', () => {
  const older = { ...manuscript.revisions[0], id: 19, status: 'resolved', due_date: '2026-10-05', created_at: '2026-10-03' };
  const markup = renderDetail('#revision-requests', { ...manuscript, revisions: [older, ...manuscript.revisions] });
  assert.equal((markup.match(/Due Oct 16, 2026/g) || []).length, 1);
  assert.equal((markup.match(/Due Oct 5, 2026/g) || []).length, 1);
  assert.match(markup, /Revision resolved/);
  assert.match(markup, /Detailed feedback belongs in its tab/);
});
test('Overview omits current state duplicates and missing files never expose PDF controls', () => {
  const markup = renderDetail('', { ...manuscript, file_name: null, adviser_name: ' ', department_name: null, program_name: null, members: [] });
  const overview = markup.slice(markup.indexOf('<section id="manuscript-overview"'), markup.indexOf('<section id="revision-requests"'));
  assert.doesNotMatch(overview, /Latest version|Last updated|Download PDF|Preview PDF|Submit Revised Manuscript/);
  assert.match(overview, /No PDF is attached/);
  assert.match(overview, /No author records available/);
  assert.match(overview, /Not assigned/);
  assert.match(overview, /Not recorded/);
});
