const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
// Compile the actual client service and its local helpers in this test process.
require.extensions['.ts'] = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  module._compile(compiled, filename);
};
const api = require('../src/services/manuscriptService.ts');
const originalFetch = global.fetch;
const originalWindow = global.window;
const originalXhr = global.XMLHttpRequest;
afterEach(() => {
  global.fetch = originalFetch;
  global.window = originalWindow;
  global.XMLHttpRequest = originalXhr;
});
test('dashboard, list, and details call real student endpoints with bearer auth and encoded filters', async () => {
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url: new URL(url), options });
    return new Response(JSON.stringify({ success: true, data: { received: true } }));
  };
  const controller = new AbortController();
  await api.getStudentDashboard('student-token', controller.signal);
  await api.getStudentManuscripts('student-token', { search: 'AI & climate', status: 'revision', sort: 'title', page: 2, pageSize: 10 });
  await api.getStudentManuscript('student-token', '101');
  assert.equal(calls[0].url.pathname, '/api/manuscripts/dashboard');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer student-token');
  assert.equal(calls[0].options.signal, controller.signal);
  assert.equal(calls[1].url.searchParams.get('search'), 'AI & climate');
  assert.equal(calls[1].url.searchParams.get('status'), 'revision');
  assert.equal(calls[1].url.searchParams.get('page'), '2');
  assert.equal(calls[2].url.pathname, '/api/manuscripts/101');
});
test('missing sessions, network failures, invalid responses, and API failures produce errors', async () => {
  await assert.rejects(api.getStudentDashboard(null), /session/);
  global.fetch = async () => { throw new Error('offline'); };
  await assert.rejects(api.getStudentDashboard('token'), /connect/);
  global.fetch = async () => new Response('invalid JSON');
  await assert.rejects(api.getStudentDashboard('token'), /unreadable/);
  global.fetch = async () => new Response(JSON.stringify({ success: false, message: 'Access denied' }), { status: 403 });
  await assert.rejects(api.getStudentDashboard('token'), /Access denied/);
});
test('401 expires the existing auth session and aborted reads do not turn into connection errors', async () => {
  const events = [];
  global.window = { dispatchEvent: event => events.push(event.type) };
  global.fetch = async () => new Response(JSON.stringify({ success: false, message: 'Expired' }), { status: 401 });
  await assert.rejects(api.getStudentDashboard('token'), /Expired/);
  assert.deepEqual(events, ['auth:session-expired']);
  const controller = new AbortController();
  controller.abort();
  const aborted = new DOMException('Aborted', 'AbortError');
  global.fetch = async () => { throw aborted; };
  await assert.rejects(api.getStudentDashboard('token', controller.signal), error => error === aborted);
});
test('successful draft saves and submissions invalidate mounted student resources', async () => {
  const events = [];
  const requests = [];
  global.window = { dispatchEvent: event => events.push(event.type) };
  global.XMLHttpRequest = class {
    upload = {};
    status = 201;
    responseText = JSON.stringify({ success: true, message: 'Saved', data: { manuscriptId: 101 } });
    open(method, url) { requests.push({ method, url }); }
    setRequestHeader() {}
    send(body) { assert.equal(body.get('manuscriptId'), '101'); this.onload(); }
  };
  const input = { title: 'Existing draft', manuscriptId: 101, authorIds: [1] };
  await api.saveManuscriptDraft(input, 'token');
  await api.submitManuscript(input, 'token');
  assert.deepEqual(events, [api.MANUSCRIPTS_CHANGED_EVENT, api.MANUSCRIPTS_CHANGED_EVENT]);
  assert.equal(requests[0].url.endsWith('/drafts'), true);
  assert.equal(requests[1].url.endsWith('/manuscripts'), true);
});
test('failed mutations do not invalidate resources, and PDF downloads stay authenticated', async () => {
  const events = [];
  global.window = { dispatchEvent: event => events.push(event.type) };
  global.XMLHttpRequest = class {
    upload = {};
    status = 404;
    responseText = JSON.stringify({ success: false, message: 'Draft unavailable' });
    open() {}
    setRequestHeader() {}
    send() { this.onload(); }
  };
  await assert.rejects(api.saveManuscriptDraft({ title: 'Draft' }, 'token'), /unavailable/);
  assert.equal(events.length, 0);
  global.fetch = async (url, options) => {
    assert.equal(new URL(url).pathname, '/api/manuscripts/101/file');
    assert.equal(options.headers.Authorization, 'Bearer token');
    return new Response('%PDF-test', { headers: { 'Content-Type': 'application/pdf' } });
  };
  assert.equal(await (await api.getStudentManuscriptPdf('token', 101)).text(), '%PDF-test');
});

const { getCurrentRevision, isRevisionOverdue } = require('../src/utils/manuscriptRevision.ts');
test('revision deadlines remain current on the due day and missing dates are not overdue', () => {
  const today = new Date(2026, 9, 8, 18);
  assert.equal(isRevisionOverdue('2026-10-07', today), true);
  assert.equal(isRevisionOverdue('2026-10-08', today), false);
  assert.equal(isRevisionOverdue('2026-10-09', today), false);
  assert.equal(isRevisionOverdue(null, today), false);
  assert.equal(isRevisionOverdue('invalid', today), false);
});
test('revision cards select the latest active request for the current reviewer without changing input', () => {
  const revisions = [
    { id: 1, reviewer_role: 'adviser', status: 'pending', created_at: '2026-10-01' },
    { id: 2, reviewer_role: 'department_head', status: 'pending', created_at: '2026-10-07' },
    { id: 3, reviewer_role: 'adviser', status: 'resolved', created_at: '2026-10-08' },
    { id: 4, reviewer_role: 'adviser', status: 'overdue', created_at: '2026-10-06' },
  ];
  assert.equal(getCurrentRevision(revisions, 'adviser').id, 4);
  assert.equal(getCurrentRevision(revisions, 'department_head').id, 2);
  assert.equal(getCurrentRevision([], 'adviser'), undefined);
  assert.deepEqual(revisions.map(item => item.id), [1, 2, 3, 4]);
});

require.extensions['.tsx'] = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  module._compile(compiled, filename);
};
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { MemoryRouter } = require('react-router');
const { AuthContext } = require('../src/contexts/AuthContextStore.ts');
const { ManuscriptCard } = require('../src/components/student/ManuscriptCard.tsx');
function renderCard(status, canEditDraft = false, fileName = 'manuscript.pdf') {
  const manuscript = {
    id: 101, title: 'A long manuscript title', status, current_version: 2,
    department_name: 'Engineering', submitted_at: '2026-10-01', updated_at: '2026-10-08',
    adviser_name: 'Assigned adviser', file_name: fileName, permissions: { canEditDraft },
  };
  return renderToStaticMarkup(React.createElement(MemoryRouter, null,
    React.createElement(AuthContext.Provider, { value: { token: 'student-token' } },
      React.createElement(ManuscriptCard, { manuscript }))));
}
test('manuscript cards expose one accessible details link for every workflow status', () => {
  for (const status of ['draft', 'submitted', 'under_adviser_review', 'adviser_approved',
    'under_department_head_review', 'revision_required', 'department_head_revision_required',
    'approved', 'archived', 'rejected']) {
    const markup = renderCard(status);
    assert.equal((markup.match(/<a\b/g) || []).length, 1, status);
    assert.match(markup, /class="manuscript-card-link"[^>]*aria-label="Open manuscript: A long manuscript title"[^>]*href="\/student\/manuscripts\/101"/);
    assert.doesNotMatch(markup, /View requested changes|View Details|Version history|Continue editing|button-primary|#revision-requests|#version-history|onClick|tabindex/);
    for (const label of ['A long manuscript title', 'Version 2', 'Review stage', 'Submitted', 'Adviser']) assert.ok(markup.includes(label), label);
    assert.doesNotMatch(markup, /Last updated/);
  }
  assert.match(renderCard('draft', true), /href="\/student\/manuscripts\/101"/);
  assert.match(renderCard('rejected', false, null), /href="\/student\/manuscripts\/101"/);
});
test('revision cards retain reviewer information and navigate to the existing details page', () => {
  const adviser = renderCard('revision_required');
  assert.doesNotMatch(adviser, /Action required|manuscript-revision-notice/);
  assert.match(adviser, />Adviser revisions</);
  assert.match(adviser, /href="\/student\/manuscripts\/101"/);
  assert.match(renderCard('department_head_revision_required'), />Department head revisions</);
});

const { isRevisionDueSoon } = require('../src/utils/manuscriptRevision.ts');
const { filterStudentUpdates, formatNotificationTimestamp } = require('../src/utils/studentNotifications.ts');
test('due-soon deadlines use calendar days and reject missing, invalid, overdue and distant dates', () => {
  const today = new Date(2026, 9, 8, 18);
  for (const value of ['2026-10-08', '2026-10-09', '2026-10-11']) assert.equal(isRevisionDueSoon(value, today), true);
  for (const value of [null, 'invalid', '2026-02-30', '2026-10-07', '2026-10-12']) assert.equal(isRevisionDueSoon(value, today), false);
});
test('notification filters respect recorded read states without classifying activity as read', () => {
  const updates = [{ event_id: 'notification-1', is_read: 0 }, { event_id: 'notification-2', is_read: 1 }, { event_id: 'activity-3', is_read: null }];
  assert.deepEqual(filterStudentUpdates(updates, 'all'), updates);
  assert.deepEqual(filterStudentUpdates(updates, 'unread').map(item => item.event_id), ['notification-1']);
  assert.deepEqual(filterStudentUpdates(updates, 'read').map(item => item.event_id), ['notification-2']);
  assert.equal(formatNotificationTimestamp(null), 'Time not recorded');
  assert.equal(formatNotificationTimestamp('invalid'), 'Time not recorded');
});
test('compact cards preserve workflow distinctions in review stages and always expose details', () => {
  const adviser = renderCard('under_adviser_review');
  const head = renderCard('under_department_head_review');
  assert.match(adviser, />In review</);
  assert.match(head, />In review</);
  assert.match(adviser, />Review stage</);
  assert.match(adviser, />Adviser</);
  assert.match(head, />Department head</);
  assert.match(renderCard('revision_required'), />For revision</);
  assert.match(renderCard('revision_required'), /href="\/student\/manuscripts\/101"/);
});

const { getManuscriptProgress, getManuscriptFeedback, formatRevisionRemainingTime } = require('../src/utils/manuscriptDetail.ts');
function progressFor(status, reviews = []) {
  return getManuscriptProgress({ status, current_version: 2, submitted_at: status === 'draft' ? null : '2026-10-01', reviews }).map(step => step.state);
}
test('approval progress reflects current workflow stages including revisions, drafts and archival', () => {
  assert.deepEqual(progressFor('draft'), ['upcoming', 'upcoming', 'upcoming', 'upcoming']);
  assert.deepEqual(progressFor('submitted'), ['current', 'upcoming', 'upcoming', 'upcoming']);
  for (const status of ['under_adviser_review', 'revision_required']) assert.deepEqual(progressFor(status), ['completed', 'current', 'upcoming', 'upcoming']);
  for (const status of ['adviser_approved', 'under_department_head_review', 'department_head_revision_required']) assert.deepEqual(progressFor(status), ['completed', 'completed', 'current', 'upcoming']);
  assert.deepEqual(progressFor('approved'), ['completed', 'completed', 'completed', 'current']);
  assert.deepEqual(progressFor('archived'), ['completed', 'completed', 'completed', 'completed']);
});
test('rejected progress uses current-version evidence and never invents a rejecting reviewer', () => {
  assert.deepEqual(progressFor('rejected'), ['completed', 'upcoming', 'upcoming', 'upcoming']);
  assert.deepEqual(progressFor('rejected', [{ reviewer_role: 'adviser', decision: 'rejected', version_number: 1 }]), ['completed', 'upcoming', 'upcoming', 'upcoming']);
  assert.deepEqual(progressFor('rejected', [{ reviewer_role: 'department_head', decision: 'rejected', version_number: 2 }]), ['completed', 'completed', 'current', 'upcoming']);
});
test('feedback merges matching revision decisions while preserving identity, version and request state', () => {
  const review = { id: 10, reviewer_role: 'adviser', reviewer_name: 'Actual Adviser', version_number: 2, decision: 'revision_required', remarks: 'Clarify methods', reviewed_at: '2026-10-08T10:00:00Z', created_at: '2026-10-08T10:00:00Z' };
  const revision = { id: 20, reviewer_role: 'adviser', remarks: 'Clarify methods', created_at: '2026-10-08T10:00:00Z', due_date: '2026-10-11', status: 'pending' };
  const data = { reviews: [review], revisions: [revision] };
  const merged = getManuscriptFeedback(data);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].review, review);
  assert.equal(merged[0].revision, revision);
  assert.equal(getManuscriptFeedback({ reviews: [review], revisions: [{ ...revision, reviewer_role: 'department_head' }] }).length, 2);
  assert.equal(getManuscriptFeedback({ reviews: [review], revisions: [{ ...revision, remarks: 'Different request' }] }).length, 2);
  assert.equal(getManuscriptFeedback({ reviews: [review], revisions: [{ ...revision, created_at: null }] }).length, 2);
  assert.equal(getManuscriptFeedback({ reviews: [review], revisions: [revision, { ...revision, id: 21 }] }).length, 3);
  assert.deepEqual(data.revisions, [revision]);
});
test('revision time remaining uses actual calendar dates with overdue and unavailable states', () => {
  const today = new Date(2026, 9, 8, 18);
  assert.equal(formatRevisionRemainingTime('2026-10-08', today), 'Due today');
  assert.equal(formatRevisionRemainingTime('2026-10-09', today), '1 day remaining');
  assert.equal(formatRevisionRemainingTime('2026-10-11', today), '3 days remaining');
  assert.equal(formatRevisionRemainingTime('2026-10-07', today), '1 day overdue');
  assert.equal(formatRevisionRemainingTime(null, today), 'No deadline assigned');
  assert.equal(formatRevisionRemainingTime('2026-02-30', today), 'No valid deadline recorded');
});
test('PDF preview reads stay bearer-authenticated, uncached, and cancellable', async () => {
  const controller = new AbortController();
  global.fetch = async (url, options) => {
    assert.equal(new URL(url).pathname, '/api/manuscripts/101/file');
    assert.equal(options.headers.Authorization, 'Bearer token');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.signal, controller.signal);
    return new Response('%PDF-file', { headers: { 'Content-Type': 'application/pdf' } });
  };
  assert.equal((await api.getStudentManuscriptPdf('token', 101, controller.signal)).type, 'application/pdf');
  controller.abort();
  const aborted = new DOMException('Aborted', 'AbortError');
  global.fetch = async () => { throw aborted; };
  await assert.rejects(api.getStudentManuscriptPdf('token', 101, controller.signal), error => error === aborted);
});

const studentResource = require('../src/hooks/useStudentResource.ts');
function renderCardWithRevisions(status, revisions, resource = {}) {
  const original = studentResource.useStudentResource;
  studentResource.useStudentResource = () => ({ data: { revisions }, error: '', isLoading: false, refresh() {}, ...resource });
  try { return renderCard(status); } finally { studentResource.useStudentResource = original; }
}
test('card deadlines sit below a separate status badge and show only valid current revision dates', () => {
  const revision = { id: 1, reviewer_role: 'adviser', status: 'pending', created_at: '2026-10-01', due_date: '2026-10-16' };
  const markup = renderCardWithRevisions('revision_required', [revision]);
  assert.match(markup, />For revision<\/span><time[^>]*dateTime="2026-10-16"[^>]*>Due Oct 16, 2026<\/time>/);
  assert.doesNotMatch(markup, /Action required|manuscript-revision-notice/);
  for (const due_date of [null, '', 'invalid', '2026-02-30', '2026-13-01', '2026-10-16T00:00:00Z']) {
    assert.doesNotMatch(renderCardWithRevisions('revision_required', [{ ...revision, due_date }]), /<time/);
  }
  assert.doesNotMatch(renderCardWithRevisions('approved', [revision]), /<time/);
  assert.doesNotMatch(renderCardWithRevisions('department_head_revision_required', [revision]), /<time/);
  assert.doesNotMatch(renderCardWithRevisions('revision_required', [{ ...revision, status: 'resolved' }]), /<time/);
  assert.match(renderCardWithRevisions('department_head_revision_required', [{ ...revision, reviewer_role: 'department_head' }]), /Due Oct 16, 2026/);
});
test('card deadlines use warning for approaching dates and danger for overdue dates', () => {
  const localDate = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  const today = new Date();
  const revision = { id: 1, reviewer_role: 'adviser', status: 'pending', created_at: '2026-10-01' };
  const renderDeadline = day => renderCardWithRevisions('revision_required', [{ ...revision, due_date: localDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + day)) }]);
  assert.match(renderDeadline(-1), /manuscript-deadline-danger/);
  assert.doesNotMatch(renderDeadline(-1), /manuscript-deadline-warning/);
  for (const day of [0, 1, 3]) assert.match(renderDeadline(day), /manuscript-deadline-warning/);
  assert.doesNotMatch(renderDeadline(4), /manuscript-deadline-(warning|danger)/);
});
test('deadline loading and API errors retain compact feedback and retry', () => {
  assert.match(renderCardWithRevisions('revision_required', [], { isLoading: true }), /Loading deadline/);
  const errorMarkup = renderCardWithRevisions('revision_required', [], { error: 'offline' });
  assert.match(errorMarkup, /Deadline unavailable/);
  assert.match(errorMarkup, /Retry revision details/);
  assert.doesNotMatch(errorMarkup, /<time/);
});
