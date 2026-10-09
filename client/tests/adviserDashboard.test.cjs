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
  summary: { pendingReviews: 1, revisionRequests: 2, approvedManuscripts: 3, assignedStudents: 4 },
  manuscripts: [{ id: 101, title: 'Actual manuscript title', student_name: 'Actual Student', current_version: 2, status: 'under_adviser_review', review_date: '2026-10-09', review_date_kind: 'uploaded' }],
};
function render(value = data, resource = {}) {
  const previous = resources.useStudentResource;
  resources.useStudentResource = () => ({ data: value, isLoading: false, error: '', refresh() {}, ...resource });
  try { return renderToStaticMarkup(React.createElement(MemoryRouter, null,
    React.createElement(AuthContext.Provider, { value: { token: 'adviser-token' } }, React.createElement(Dashboard)))); }
  finally { resources.useStudentResource = previous; }
}
test('adviser dashboard renders real totals, manuscript details and native review navigation', () => {
  const markup = render();
  for (const text of ['Adviser dashboard','Pending Reviews','Revision Requests','Approved Manuscripts','Assigned Students','Manuscripts Requiring Review','Actual manuscript title','Actual Student','v2','Latest version uploaded','Oct 9, 2026','Adviser review']) assert.ok(markup.includes(text), text);
  assert.ok(markup.includes('href="/adviser/reviews/101"'));
  assert.equal((markup.match(/<a /g) || []).length, 1);
  assert.doesNotMatch(markup, /Quick links|Priority review queue|newly assigned final-year/);
});
test('loading, errors and empty data never show invented stats or queue rows', () => {
  assert.match(render(null, { isLoading: true }), /Loading your adviser dashboard/);
  const error = render(null, { error: 'Database unavailable' });
  assert.match(error, /Database unavailable/);
  assert.match(error, /Try again/);
  assert.doesNotMatch(error, /Actual manuscript title/);
  const empty = render({ summary: { pendingReviews: 0, revisionRequests: 0, approvedManuscripts: 0, assignedStudents: 0 }, manuscripts: [] });
  assert.match(empty, /No manuscripts awaiting review/);
  assert.equal((empty.match(/stat-value">0</g) || []).length, 4);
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
