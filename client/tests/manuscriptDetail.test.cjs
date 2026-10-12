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
test('details use full title, breadcrumbs, three accessible tabs and one Overview deadline', () => {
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
  assert.doesNotMatch(header, /Review stage:/);
  assert.doesNotMatch(header, /Latest version:/);
  assert.equal((header.match(/Due Oct 16, 2026/g) || []).length, 0);
  const overview = markup.slice(markup.indexOf('<section id="manuscript-overview"'), markup.indexOf('<section id="revision-requests"'));
  assert.doesNotMatch(overview, /Latest revision request|View requested changes/);
  assert.doesNotMatch(overview, /Detailed feedback belongs in its tab|Latest version|Last updated|Review stage:/);
  assert.match(overview, /Due Oct 16, 2026/);
  assert.match(overview, /Original submission/);
  assert.doesNotMatch(header, /Review manuscript information|Edit and submit draft/);
  assert.equal((markup.match(/Due Oct 16, 2026/g) || []).length, 2);
  assert.match(overview, /No abstract provided/);
  assert.match(overview, /No keywords provided/);
});
test('legacy deep links select the corresponding panel and keep hidden panels out of keyboard navigation', () => {
  for (const [hash, key, panel] of [['#revision-requests', 'feedback', 'revision-requests'], ['#feedback-revisions', 'feedback', 'revision-requests'], ['#version-history', 'versions', 'version-history'], ['#manuscript-pdf-actions', 'versions', 'version-history']]) {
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
  assert.equal((versions.match(/>Preview PDF</g) || []).length, 0);
  assert.match(versions, /Preview and download are unavailable for previous versions/);
  const ids = [...markup.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'PDF controls and tab panels have unique IDs');
});
test('resubmission requires server permission and retains historical feedback', () => {
  const markup = renderDetail('#revision-requests');
  assert.doesNotMatch(markup, /Submit Revised Manuscript/);
  assert.match(markup, /Resubmission is available to research members/);
  assert.doesNotMatch(markup, />Submit Revision<|>Resubmit Manuscript<|type="file"/);
  assert.match(markup, /Historical feedback remains available/);
  assert.match(markup, /Version 1/);
  assert.match(markup, /Detailed feedback belongs in its tab/);
  const resolved = { ...manuscript, status: 'under_adviser_review', revisions: [{ ...manuscript.revisions[0], status: 'resolved' }] };
  const changed = renderDetail('', resolved);
  assert.doesNotMatch(changed.slice(0, changed.indexOf('role="tablist"')), /<time/);
  assert.doesNotMatch(changed, /Submit Revised Manuscript/);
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

test('Overview and revision records retain their deadlines while older requests keep contextual dates', () => {
  const older = { ...manuscript.revisions[0], id: 19, status: 'resolved', due_date: '2026-10-05', created_at: '2026-10-03' };
  const markup = renderDetail('#revision-requests', { ...manuscript, revisions: [older, ...manuscript.revisions] });
  assert.equal((markup.match(/Due Oct 16, 2026/g) || []).length, 2);
  assert.equal((markup.match(/Due Oct 5, 2026/g) || []).length, 1);
  assert.match(markup, /Revision resolved/);
  assert.match(markup, /Detailed feedback belongs in its tab/);
});
test('Overview omits current state duplicates and missing files never expose PDF controls', () => {
  const markup = renderDetail('', { ...manuscript, file_name: null, adviser_name: ' ', department_name: null, program_name: null, members: [] });
  const overview = markup.slice(markup.indexOf('<section id="manuscript-overview"'), markup.indexOf('<section id="revision-requests"'));
  assert.doesNotMatch(overview, /Latest version|Last updated|Download PDF|Preview PDF|Submit Revised Manuscript/);
  assert.doesNotMatch(overview, /No PDF is attached/);
  assert.match(overview, /No author records available/);
  assert.match(overview, /Not assigned/);
  assert.match(overview, /Not recorded/);
});

const { getManuscriptProgress, getManuscriptKeywords, getVersionReviewOutcome } = require('../src/utils/manuscriptDetail.ts');
test('latest reviewer decisions survive head revision and resubmission', () => {
  const reviews = [
    {id:1, reviewer_role:'adviser', decision:'approved', version_number:1},
    {id:2, reviewer_role:'department_head', decision:'revision_required', version_number:1},
  ];
  const progress = (status, current_version=1, records=reviews) => getManuscriptProgress({...manuscript,status,current_version,reviews:records});
  assert.deepEqual(progress('department_head_revision_required').map(step=>step.status), ['Completed','Approved','Needs Revision','Not Reached']);
  assert.deepEqual(progress('under_department_head_review',2).map(step=>step.status), ['Completed','Approved','Pending Review','Not Reached']);
  for (const status of ['department_head_revision_required', 'under_department_head_review']) {
    const steps = progress(status, status === 'under_department_head_review' ? 2 : 1);
    assert.deepEqual(steps.map(step => step.isActive), [false, false, true, false]);
  }
  assert.deepEqual(progress('under_adviser_review',2,[{id:1,reviewer_role:'adviser',decision:'revision_required',version_number:1}]).map(step=>step.status), ['Completed','Pending Review','Not Started','Not Reached']);
  const approved=[...reviews,{id:3,reviewer_role:'department_head',decision:'approved',version_number:2}];
  assert.deepEqual(progress('approved',2,approved.reverse()).map(step=>step.status), ['Completed','Approved','Approved','Approved']);
  const markup=renderDetail('',{...manuscript,status:'department_head_revision_required',current_version:1,reviews});
  assert.match(markup,/progress-completed[^>]*><strong>Adviser Review<\/strong><span>Approved/);
  assert.match(markup,/progress-revision[^>]*><strong>Department Head Review<\/strong><span>Needs Revision/);
  assert.equal((markup.match(/progress-active/g) || []).length, 1);
  assert.match(markup, /progress-revision progress-active" aria-current="step"/);
  assert.doesNotMatch(markup,/Current stage|>Upcoming</);
});
test('abstract preview is shortened only for long text and keywords use real JSON or comma-separated values', () => {
  const long = 'Research findings and methodology. '.repeat(50);
  const markup = renderDetail('', { ...manuscript, abstract: long, keywords: '["methods", "energy", "methods"]' });
  assert.match(markup, /aria-expanded="false"[^>]*aria-controls="manuscript-abstract"[^>]*>Show More/);
  assert.ok(!markup.includes(long));
  assert.match(markup, /<li>methods<\/li><li>energy<\/li>/);
  assert.doesNotMatch(renderDetail('', { ...manuscript, abstract: 'A short abstract.' }), /Show More|Show Less/);
  assert.deepEqual(getManuscriptKeywords(' energy, methods, energy '), ['energy', 'methods']);
  assert.deepEqual(getManuscriptKeywords('[" valid ", null, 42, ""]'), ['valid']);
  assert.deepEqual(getManuscriptKeywords(null), []);
});
test('version outcomes use the newest recorded decision for that version only', () => {
  const reviews = [
    { id: 3, reviewer_role: 'adviser', version_number: 2, decision: 'revision_required', reviewed_at: '2026-10-09' },
    { id: 1, reviewer_role: 'department_head', version_number: 1, decision: 'approved', reviewed_at: '2026-10-08' },
    { id: 2, reviewer_role: 'adviser', version_number: 2, decision: 'approved', reviewed_at: '2026-10-07' },
    { id: 4, reviewer_role: 'department_head', version_number: 2, decision: 'pending', reviewed_at: '2026-10-10' },
  ];
  assert.equal(getVersionReviewOutcome({ reviews }, 2), 'Adviser: revision required');
  assert.equal(getVersionReviewOutcome({ reviews }, 1), 'Department head: approved');
  assert.equal(getVersionReviewOutcome({ reviews }, 3), 'No review decision recorded');
  assert.deepEqual(reviews.map(review => review.id), [3, 1, 2, 4]);
  const versions = renderDetail('#version-history').split('<section id="version-history"')[1];
  assert.match(versions, />Latest</);
  assert.match(versions, /Review outcome/);
});
test('revision records identify requesting role and request date without inventing absent deadlines', () => {
  const markup = renderDetail('#revision-requests', { ...manuscript, status: 'department_head_revision_required', revisions: [{ ...manuscript.revisions[0], reviewer_role: 'department_head', due_date: null }] });
  assert.match(markup, /Department head revision request/);
  assert.match(markup, /Requested Oct 9, 2026/);
  assert.match(markup, /Deadline not recorded/);
  assert.doesNotMatch(markup.split('role="tablist"')[0], /<time/);
});

test('detail sections own their metadata and document actions without duplicated stage or manuscript badges', () => {
  const markup = renderDetail();
  const header = markup.slice(0, markup.indexOf('role="tablist"'));
  const overview = markup.split('<section id="manuscript-overview"')[1].split('<section id="revision-requests"')[0];
  const feedback = markup.split('<section id="revision-requests"')[1].split('<section id="version-history"')[0];
  assert.doesNotMatch(header, /Review stage:/);
  assert.equal((header.match(/status-badge/g) || []).length, 1);
  assert.equal((overview.match(/manuscript-progress"/g) || []).length, 1);
  assert.equal((overview.match(/>Download PDF</g) || []).length, 0);
  assert.equal((overview.match(/>Preview PDF</g) || []).length, 0);
  assert.doesNotMatch(overview, /Document actions/);
  assert.doesNotMatch(feedback, /Feedback filters|>All feedback<|>Revision requests<|>Review decisions</);
  assert.doesNotMatch(feedback, /status-badge|manuscript-progress|<dt>Authors|<dt>Program|<dt>Department/);
  assert.equal((feedback.match(/Latest revision request/g) || []).length, 1);
});
test('empty revision requests keep actual review feedback available without inventing version submitters', () => {
  const markup = renderDetail('#revision-requests', { ...manuscript, revisions: [] });
  assert.match(markup, /No revision requests/);
  assert.match(markup, /Historical feedback remains available/);
  assert.match(markup, /Submitter names and later submission dates are not recorded/);
  const empty = renderDetail('#revision-requests', { ...manuscript, revisions: [], reviews: [] });
  assert.match(empty, /No review feedback has been recorded yet/);
});

test('eligible resubmission opens the feedback panel and displays active feedback once above the PDF form', () => {
  const active = {
    ...manuscript,
    permissions: { canEditDraft:false, canResubmit:true, revisionRequestId:20 },
    revisions: [{ ...manuscript.revisions[0], manuscript_version_id:2, requested_by:5, reviewer_name:'Active Reviewer' }],
    reviews: [
      ...manuscript.reviews,
      { id:11,reviewer_id:5,reviewer_role:'adviser',reviewer_name:'Active Reviewer',version_number:2,decision:'revision_required',remarks:manuscript.revisions[0].remarks,reviewed_at:'2026-10-09',created_at:'2026-10-09' },
    ],
  };
  const markup=renderDetail('#resubmit-manuscript',active);
  assert.equal(getManuscriptDetailTab('#resubmit-manuscript'),'feedback');
  assert(markup.includes('id="resubmit-manuscript" tabindex="-1"'));
  const overview=markup.split('<section id="manuscript-overview"')[1].split('<section id="revision-requests"')[0];
  assert(overview.includes('>Resubmit Manuscript<'));
  assert(overview.includes('Due Oct 16, 2026'));
  const feedback=markup.split('<section id="revision-requests"')[1].split('<section id="version-history"')[0];
  assert(feedback.includes('type="file"'));
  assert(feedback.includes('accept=".pdf,application/pdf"'));
  assert(feedback.includes('Response to reviewer'));
  assert(feedback.includes('>Submit Revision<'));
  assert(feedback.indexOf('Detailed feedback belongs in its tab.')<feedback.indexOf('type="file"'));
  assert.equal(feedback.split('Detailed feedback belongs in its tab.').length-1,1);
  assert(feedback.includes('Active Reviewer'));
  assert(feedback.includes('Historical feedback remains available'));
  assert.equal(feedback.split('Due Oct 16, 2026').length-1,1);
  for (const status of ['draft','under_adviser_review','under_department_head_review','approved','archived','rejected']) {
    const value=renderDetail('',{...active,status});
    assert(!value.includes('>Resubmit Manuscript<'));
    assert(!value.includes('type="file"'));
  }
});


test('expired revisions hide student resubmission and extending the deadline restores the same form', () => {
  const { REVISION_DEADLINE_PASSED } = require('../src/utils/manuscriptRevision.ts');
  const expired = {...manuscript, permissions:{...manuscript.permissions,canResubmit:true,revisionRequestId:20},revisions:manuscript.revisions.map(revision=>({...revision,due_date:'2020-01-01'}))};
  const markup = renderDetail('#revision-requests', expired);
  assert(markup.includes(REVISION_DEADLINE_PASSED));
  assert(!markup.includes('>Resubmit Manuscript<'));
  assert(!markup.includes('type="file"'));
  const extended = {...expired,revisions:expired.revisions.map(revision=>({...revision,due_date:'2099-12-31'}))};
  const restored = renderDetail('#revision-requests',extended);
  assert(restored.includes('>Resubmit Manuscript<'));
  assert(restored.includes('type="file"'));
  assert(!restored.includes(REVISION_DEADLINE_PASSED));
});
