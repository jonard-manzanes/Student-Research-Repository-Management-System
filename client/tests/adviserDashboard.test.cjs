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
const { MemoryRouter } = require('react-router');
const { AuthContext } = require('../src/contexts/AuthContextStore.ts');
const resources = require('../src/hooks/useStudentResource.ts');
const Dashboard = require('../src/pages/adviser/Dashboard.tsx').default;
const api = require('../src/services/adviserReviewService.ts');
const originalFetch = global.fetch;
const originalWindow = global.window;
afterEach(() => { global.fetch = originalFetch; global.window = originalWindow; });
const data = {
  summary: { pendingReviews: 1, revisionRequests: 2, revisionManuscripts: 5, approvedManuscripts: 3, assignedStudents: 4 },
  manuscripts: [{ id: 101, title: 'Actual manuscript title', student_name: 'Actual Student', current_version: 2, status: 'under_adviser_review', submitted_at: '2026-10-09', review_date: '2026-10-09', review_date_kind: 'uploaded' }],
  recentlyApproved: [{ id: 102, title: 'Approved study', status: 'under_department_head_review', current_version: 1, student_name: 'Approved Student', approved_at: '2026-10-12' }],
  recentActivity: [{ id: 'review-7', manuscript_id: 102, title: 'Approved study', kind: 'approved', actor_name: 'Ada Adviser', occurred_at: '2026-10-12' }],
};
function render(value = data, resource = {}) {
  const previous = resources.useStudentResource;
  resources.useStudentResource = () => ({ data: value, isLoading: false, error: '', refresh() {}, ...resource });
  try { return renderToStaticMarkup(React.createElement(MemoryRouter, null,
    React.createElement(AuthContext.Provider, { value: { token: 'adviser-token' } }, React.createElement(Dashboard)))); }
  finally { resources.useStudentResource = previous; }
}
test('adviser dashboard mirrors the mobile sections with real totals, dates and review navigation', () => {
  const markup = render();
  for (const text of ['Assigned Students','Awaiting Review','Requiring Revision','Pending Reviews','Recently Approved','Recent Manuscript Activity','Actual manuscript title','Actual Student','Submitted Oct 9, 2026','Approved Student','Approved Oct 12, 2026','Ada Adviser approved “Approved study”','Go to pending reviews']) assert.ok(markup.includes(text), text);
  assert.match(markup, /stat-value">5</);
  assert.ok(markup.includes('href="/adviser/reviews/101"'));
  assert.ok(markup.includes('href="/adviser/reviews/102"'));
  assert.doesNotMatch(markup, /Not yet recorded/);
  assert.doesNotMatch(markup, /Quick links|Priority review queue|newly assigned final-year/);
});

test('dashboard shows three newest submissions without mutating the API queue and links to pending reviews', () => {
  const manuscripts = [1, 6, 2, 5, 3, 4].map(day => ({ ...data.manuscripts[0], id: day, title: `Study ${day}`, submitted_at: `2026-10-0${day}`, review_date: '2026-12-01' }));
  const before = manuscripts.map(item => item.id);
  const markup = render({ ...data, manuscripts, recentlyApproved: [], recentActivity: [] });
  const links = [...markup.matchAll(/href="\/adviser\/reviews\/(\d+)"/g)].map(match => Number(match[1]));
  assert.deepEqual(links, [6, 5, 4]);
  assert.deepEqual(manuscripts.map(item => item.id), before);
  assert.match(markup, /href="\/adviser\/reviews"[^>]*>Go to pending reviews<\/a>/);
  assert.match(markup, /title="Study 6"/);
});
test('loading, errors and empty data never show invented stats or queue rows', () => {
  assert.match(render(null, { isLoading: true }), /Loading your adviser dashboard/);
  const error = render(null, { error: 'Database unavailable' });
  assert.match(error, /Database unavailable/);
  assert.match(error, /Try again/);
  assert.doesNotMatch(error, /Actual manuscript title/);
  const empty = render({ summary: { pendingReviews: 0, revisionRequests: 0, revisionManuscripts: 0, approvedManuscripts: 0, assignedStudents: 0 }, manuscripts: [], recentlyApproved: [], recentActivity: [] });
  for (const text of ['No manuscripts are waiting for your review.','No approved manuscripts yet.','No recent activity.']) assert.ok(empty.includes(text), text);
  assert.doesNotMatch(empty, /Go to pending reviews/);
  assert.equal((empty.match(/stat-value">0</g) || []).length, 3);
});
test('dashboard requests preserve bearer identity, cancellation and uncached reads', async () => {
  const controller = new AbortController();
  global.fetch = async (url, options) => {
    assert.equal(new URL(url).pathname, '/api/adviser/dashboard');
    assert.equal(options.headers.Authorization, 'Bearer adviser-token');
    assert.equal(options.signal, controller.signal);
    assert.equal(options.cache, 'no-store');
    return new Response(JSON.stringify({ success: true, data }));
  };
  assert.deepEqual(await api.getAdviserDashboard('adviser-token', controller.signal), data);
  await assert.rejects(api.getAdviserDashboard(null), /session/);
});
test('dashboard errors retain authentication expiry and abort semantics', async () => {
  const events = [];
  global.window = { dispatchEvent: event => events.push(event.type) };
  global.fetch = async () => new Response(JSON.stringify({ success: false, message: 'Expired' }), { status: 401 });
  await assert.rejects(api.getAdviserDashboard('token'), /Expired/);
  assert.deepEqual(events, ['auth:session-expired']);
  global.fetch = async () => new Response('invalid JSON');
  await assert.rejects(api.getAdviserDashboard('token'), /unreadable/);
  global.fetch = async () => { throw new Error('offline'); };
  await assert.rejects(api.getAdviserDashboard('token'), /connect/);
  const controller = new AbortController(); controller.abort();
  const aborted = new DOMException('Aborted', 'AbortError');
  global.fetch = async () => { throw aborted; };
  await assert.rejects(api.getAdviserDashboard('token', controller.signal), error => error === aborted);
});
test('successful adviser decisions refresh mounted dashboard resources', async () => {
  const events = [];
  global.window = { dispatchEvent: event => events.push(event.type) };
  global.fetch = async () => new Response(JSON.stringify({ success: true, message: 'Saved' }));
  await api.approveManuscript('token', 101);
  await api.requestManuscriptRevision('token', 101, 'Clarify methods', '2026-12-01');
  assert.deepEqual(events, ['manuscripts-changed', 'manuscripts-changed']);
  global.fetch = async () => new Response(JSON.stringify({ success: false, message: 'Denied' }), { status: 403 });
  await assert.rejects(api.approveManuscript('token', 101), /Denied/);
  assert.equal(events.length, 2);
});


test('review list hides zero count and manual refresh, preserves rows during automatic reads and retries errors', () => {
  const Reviews = require('../src/pages/adviser/Manuscript_Reviews.tsx').default;
  const previous = resources.useStudentResource;
  const renderReviews = resource => {
    resources.useStudentResource = () => ({ data: [], isLoading: false, error: '', refresh() {}, ...resource });
    return renderToStaticMarkup(React.createElement(MemoryRouter, null,
      React.createElement(AuthContext.Provider, { value: { token: 'adviser-token' } }, React.createElement(Reviews))));
  };
  try {
    const empty = renderReviews({});
    assert.match(empty, /No manuscripts awaiting review/);
    assert.doesNotMatch(empty, /0 waiting|>Refresh</);
    const populated = renderReviews({ data: data.manuscripts, isLoading: true });
    assert.match(populated, /Actual manuscript title/);
    assert.match(populated, /Showing 1–1 of 1 manuscripts/);
    assert.match(populated, /href="\/adviser\/reviews\/101"/);
    assert.doesNotMatch(populated, /Loading manuscripts|No manuscripts awaiting review/);
    assert.match(renderReviews({ error: 'Connection failed' }), /Try again/);
  } finally { resources.useStudentResource = previous; }
});

test('review list checks every minute only while visible and clears the timer when unmounted', () => {
  const Reviews = require('../src/pages/adviser/Manuscript_Reviews.tsx').default;
  const previousResource = resources.useStudentResource, previousEffect = React.useEffect, previousDocument = global.document;
  let scheduled, cleanup, refreshed = 0, cleared;
  resources.useStudentResource = () => ({ data: [], isLoading: false, error: '', refresh: () => refreshed++ });
  React.useEffect = effect => { cleanup = effect(); };
  global.window = { setInterval(callback, delay) { assert.equal(delay, 60000); scheduled = callback; return 42; }, clearInterval(id) { cleared = id; } };
  global.document = { visibilityState: 'hidden' };
  try {
    renderToStaticMarkup(React.createElement(MemoryRouter, null,
      React.createElement(AuthContext.Provider, { value: { token: 'adviser-token' } }, React.createElement(Reviews))));
    scheduled(); assert.equal(refreshed, 0);
    global.document.visibilityState = 'visible'; scheduled(); assert.equal(refreshed, 1);
    cleanup(); assert.equal(cleared, 42);
  } finally { resources.useStudentResource = previousResource; React.useEffect = previousEffect; global.document = previousDocument; }
});
