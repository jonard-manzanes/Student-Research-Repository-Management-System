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
const History = require('../src/pages/adviser/Review_History.tsx').default;
const Detail = require('../src/pages/adviser/Historical_Review.tsx').default;
const api = require('../src/services/adviserReviewService.ts');
const originalFetch = global.fetch;
const originalWindow = global.window;
afterEach(() => { global.fetch = originalFetch; global.window = originalWindow; });

const record = { id: 31, manuscript_id: 101, title: 'Actual reviewed manuscript', student_name: 'Actual Student', version_number: 1, review_date: '2026-10-09', decision: 'revision_required', remarks: 'Original submitted comments', file_name: 'version-one.pdf', version_created_at: '2026-10-01', can_access_pdf: 0 };
const list = { items: [record, { ...record, id: 32, version_number: 2, decision: 'approved' }], pagination: { page: 1, pageSize: 10, total: 12, totalPages: 2 } };
function render(path = '/adviser/history', data = list, resource = {}) {
  const previous = resources.useStudentResource;
  resources.useStudentResource = () => ({ data, isLoading: false, error: '', refresh() {}, ...resource });
  try { return renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [path] },
    React.createElement(AuthContext.Provider, { value: { token: 'adviser-token' } }, React.createElement(Routes, null,
      React.createElement(Route, { path: '/adviser/history', element: React.createElement(History) }),
      React.createElement(Route, { path: '/adviser/history/:id', element: React.createElement(Detail) }))))); }
  finally { resources.useStudentResource = previous; }
}
test('history preserves version events and has search filters sorting and native detail links', () => {
  const markup = render();
  for (const value of ['Review History', 'Actual reviewed manuscript', 'Actual Student', 'v1', 'v2', 'Oct 9, 2026', 'Review decision', 'Newest first', '12 reviews found', 'Page 1 of 2']) assert.ok(markup.includes(value), value);
  assert.ok(markup.includes('href="/adviser/history/31"'));
  assert.ok(markup.includes('href="/adviser/history/32"'));
  assert.doesNotMatch(markup, /View Details|Campus services manuscript|20 May 2026/);
  const filtered = render('/adviser/history?search=Energy&decision=approved&sort=oldest');
  assert.match(filtered, /value="Energy"/);
  assert.match(filtered, /value="approved" selected/);
  assert.match(filtered, /value="oldest" selected/);
});
test('historical details show original feedback and version and expose no decision editing', () => {
  const data = { ...record, revisions: [{ id: 41, due_date: '2026-12-01', status: 'pending' }] };
  const markup = render('/adviser/history/31', data);
  assert.match(markup, /<dt>Research Members<\/dt>/);
  assert.match(markup, /Submitting student: Actual Student/);
  assert.match(markup, /Full member list unavailable/);
  assert.equal((markup.match(/Actual Student/g) || []).length, 1);
  assert.doesNotMatch(markup, /<dt>Student<\/dt>/);
  for (const value of ['read-only', 'v1', 'Original submitted comments', 'Dec 1, 2026', 'version-one.pdf', 'unavailable under current access permissions']) assert.ok(markup.includes(value), value);
  assert.doesNotMatch(markup, /<textarea|Approve and forward|Send request|>Download PDF</);
  const allowed = render('/adviser/history/31', { ...data, can_access_pdf: 1 });
  assert.match(allowed, /Download PDF/);
  assert.match(allowed, /Preview PDF/);
});
test('history loading empty errors and retries never display invented decisions', () => {
  assert.match(render('/adviser/history', null, { isLoading: true }), /Loading your review history/);
  const error = render('/adviser/history', null, { error: 'Access denied' });
  assert.match(error, /Try again/);
  assert.match(error, /Access denied/);
  assert.doesNotMatch(error, /Actual reviewed manuscript/);
  const empty = { items: [], pagination: { page: 1, pageSize: 10, total: 0, totalPages: 0 } };
  assert.match(render('/adviser/history', empty), /No review history yet/);
  assert.match(render('/adviser/history?search=unmatched', empty), /No matching reviews/);
});
test('history API requests use encoded filters review IDs bearer auth and cancellation', async () => {
  const calls = [];
  global.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return new Response(JSON.stringify({ success: true, data: list })); };
  const controller = new AbortController();
  await api.getAdviserReviewHistory('adviser-token', { search: 'AI & climate', decision: 'revision_required', sort: 'oldest', page: 2, pageSize: 10 }, controller.signal);
  await api.getHistoricalAdviserReview('adviser-token', '31', controller.signal);
  assert.equal(calls[0].url.pathname, '/api/adviser/reviews');
  assert.equal(calls[0].url.searchParams.get('search'), 'AI & climate');
  assert.equal(calls[0].url.searchParams.get('page'), '2');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer adviser-token');
  assert.equal(calls[0].options.signal, controller.signal);
  assert.equal(calls[1].url.pathname, '/api/adviser/reviews/31');
  global.fetch = async (url, options) => { assert.equal(new URL(url).pathname, '/api/adviser/reviews/31/file'); assert.equal(options.signal, controller.signal); return new Response('%PDF-reviewed', { headers: { 'Content-Type': 'application/pdf' } }); };
  assert.equal(await (await api.getHistoricalReviewPdf('adviser-token', 31, controller.signal)).text(), '%PDF-reviewed');
});

test('missing manuscript or version metadata never hides an actual review or invents PDF access', () => {
  const missing = { ...record, title: null, student_name: null, version_number: null, file_name: null, can_access_pdf: 0, revisions: [] };
  const markup = render('/adviser/history/31', missing);
  assert.match(markup, /Manuscript metadata unavailable/);
  assert.match(markup, /Research members unavailable/);
  assert.match(markup, /Original submitted comments/);
  assert.doesNotMatch(markup, /vnull|Download PDF|Preview PDF/);
});
