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
const { HistoricalReviewContent, HistoricalReviewEntry } = require('../src/components/workspace/HistoricalReviewEntry.tsx');
const api = require('../src/services/adviserReviewService.ts');
const { groupAdviserHistory, selectAdviserHistoryGroups } = require('../src/utils/adviserHistory.ts');
const originalFetch = global.fetch;
const originalWindow = global.window;
afterEach(() => { global.fetch = originalFetch; global.window = originalWindow; });

const record = { id: 31, manuscript_id: 101, title: 'Actual reviewed manuscript', student_name: 'Actual Student', version_number: 1, review_date: '2026-10-09', decision: 'revision_required', remarks: 'Original submitted comments', file_name: 'version-one.pdf', version_created_at: '2026-10-01', can_access_pdf: 0 };
const list = { items: [record, { ...record, id: 32, version_number: 2, decision: 'approved' }], pagination: { page: 1, pageSize: 10, total: 12, totalPages: 2 } };
function render(path = '/adviser/history', data = list, resource = {}, content = false) {
  const previous = resources.useStudentResource;
  resources.useStudentResource = () => ({ data, isLoading: false, error: '', refresh() {}, ...resource });
  try { return renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [path] },
    React.createElement(AuthContext.Provider, { value: { token: 'adviser-token' } }, React.createElement(Routes, null,
      React.createElement(Route, { path: '/adviser/history', element: content ? React.createElement(HistoricalReviewContent, { review: record }) : React.createElement(History) }))))); }
  finally { resources.useStudentResource = previous; }
}
test('history preserves version events and has search filters sorting and expandable timelines without navigation', () => {
  const markup = render();
  for (const value of ['Review History', 'Actual reviewed manuscript', 'v1', 'v2', 'Oct 9, 2026', 'Review decision', 'Newest first', '1 manuscript', '2 review decisions']) assert.ok(markup.includes(value), value);
  assert.equal((markup.match(/<h2>Actual reviewed manuscript<\/h2>/g) || []).length, 1);
  assert.ok(markup.indexOf('id="historical-review-32"') < markup.indexOf('id="historical-review-31"'));
  assert.match(markup, /status-approved/);
  assert.match(markup, /<details class="history-group-timeline"><summary/);
  assert.match(markup, /<details id="historical-review-31"/);
  assert.doesNotMatch(markup, /href="\/adviser\/history\//);
  assert.doesNotMatch(markup, /Original submitted comments/);
  assert.doesNotMatch(markup, /View Details|Campus services manuscript|20 May 2026/);
  const filtered = render('/adviser/history?search=Energy&decision=approved&sort=oldest');
  assert.match(filtered, /value="Energy"/);
  assert.match(filtered, /value="approved" selected/);
  assert.match(filtered, /value="oldest" selected/);
});

test('groups retain repeated version decisions, distinct same-title manuscripts and orphaned reviews', () => {
  const records = [record, { ...record, id: 33, decision: 'approved', review_date: '2026-10-10' },
    { ...record, id: 34, manuscript_id: 102 }, { ...record, id: 35, manuscript_id: null },
    { ...record, id: 36, manuscript_id: null }, record];
  const groups = groupAdviserHistory(records);
  assert.equal(groups.length, 4);
  assert.deepEqual(groups[0].reviews.map(review => review.id), [33, 31]);
  assert.deepEqual(groups[0].reviews.map(review => review.version_number), [1, 1]);
  assert.equal(groups[0].reviews[0].decision, 'approved');
  assert.equal(records[0].id, 31, 'input order is unchanged');
  const selected = selectAdviserHistoryGroups(groups, { decision: 'revision_required', sort: 'oldest', page: 1, pageSize: 10 });
  assert.equal(selected.total, 4);
  assert.deepEqual(selected.groups.at(-1).reviews.map(review => review.id), [33, 31], 'filter preserves complete timeline and latest badge');
  const markup = render('/adviser/history?decision=revision_required', { ...list, items: records });
  assert.match(markup, /id="historical-review-33"/);
  assert.match(markup, /id="historical-review-31"/);
});

test('group pagination never splits a timeline and missing dates sort behind recorded dates', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ ...record, id: 100 + i, manuscript_id: 200 + i }));
  items.push({ ...items[0], id: 500, review_date: null, version_number: null });
  const groups = groupAdviserHistory(items);
  assert.equal(groups[0].reviews.at(-1).id, 500);
  const selected = selectAdviserHistoryGroups(groups, { decision: 'all', sort: 'newest', page: 99, pageSize: 10 });
  assert.equal(selected.page, 2);
  assert.equal(selected.totalPages, 2);
  assert.equal(selected.groups.length, 2);
  const markup = render('/adviser/history?page=2', { ...list, items });
  assert.match(markup, /Showing 8–12 of 12 manuscripts/);
  assert.match(markup, /Version unavailable/);
  assert.match(markup, /id="historical-review-500"/);
});

test('complete history loads all API pages with search and no decision filter', async () => {
  const calls = [];
  global.fetch = async (url, options) => {
    const query = new URL(url).searchParams;
    calls.push(query.get('page'));
    assert.equal(query.get('search'), 'Member Name');
    assert.equal(query.get('decision'), 'all');
    assert.equal(query.get('pageSize'), '50');
    assert.equal(options.headers.Authorization, 'Bearer adviser-token');
    assert.equal(options.signal, controller.signal);
    const items = query.get('page') === '1' ? [record] : [{ ...record, id: 32, decision: 'approved' }];
    return new Response(JSON.stringify({ success: true, data: { items, pagination: { totalPages: 2 } } }));
  };
  const controller = new AbortController();
  const result = await api.getCompleteAdviserReviewHistory('adviser-token', 'Member Name', controller.signal);
  assert.deepEqual(calls, ['1', '2']);
  assert.deepEqual(groupAdviserHistory(result.items)[0].reviews.map(review => review.id), [32, 31]);
  global.fetch = async () => {
    controller.abort();
    return new Response(JSON.stringify({ success: true, data: { items: [record], pagination: { totalPages: 2 } } }));
  };
  await assert.rejects(api.getCompleteAdviserReviewHistory('adviser-token', '', controller.signal), { name: 'AbortError' });
});

test('a later API page failure rejects incomplete history instead of displaying partial groups', async () => {
  global.fetch = async url => new URL(url).searchParams.get('page') === '1'
    ? new Response(JSON.stringify({ success: true, data: { items: [record], pagination: { totalPages: 2 } } }))
    : new Response(JSON.stringify({ success: false, message: 'History unavailable' }), { status: 500 });
  await assert.rejects(api.getCompleteAdviserReviewHistory('adviser-token', ''), /History unavailable/);
});
test('expanded review content shows original feedback, deadlines and PDF information without decision editing', () => {
  const data = { ...record, revisions: [{ id: 41, due_date: '2026-12-01', status: 'pending' }] };
  const markup = render('/adviser/history', data, {}, true);
  assert.match(markup, /<dt>Research Members<\/dt>/);
  assert.match(markup, /Submitting student: Actual Student/);
  assert.match(markup, /Full member list unavailable/);
  assert.equal((markup.match(/Actual Student/g) || []).length, 1);
  assert.doesNotMatch(markup, /<dt>Student<\/dt>/);
  for (const value of ['Submitted feedback', 'Original submitted comments', 'Dec 1, 2026', 'version-one.pdf', 'unavailable under current access permissions']) assert.ok(markup.includes(value), value);
  assert.doesNotMatch(markup, /<textarea|Approve and forward|Send request|>Download PDF</);
  const allowed = render('/adviser/history', { ...data, can_access_pdf: 1 }, {}, true);
  assert.match(allowed, /Download PDF/);
  assert.match(allowed, /Preview PDF/);
  assert.match(allowed, /id="historical-review-31-pdf-actions"/);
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
  const markup = render('/adviser/history', missing, {}, true);
  assert.match(markup, /Research members unavailable/);
  assert.match(markup, /Original submitted comments/);
  assert.doesNotMatch(markup, /vnull|Download PDF|Preview PDF/);
});

test('expanded content retains list feedback during loading or detail errors and offers retry', () => {
  const loading = render('/adviser/history', null, { isLoading: true }, true);
  assert.match(loading, /Original submitted comments/);
  assert.match(loading, /version-one.pdf/);
  assert.match(loading, /Loading historical review information/);
  assert.doesNotMatch(loading, /Download PDF|Preview PDF/);
  const error = render('/adviser/history', null, { error: 'Access denied' }, true);
  assert.match(error, /Original submitted comments/);
  assert.match(error, /Access denied/);
  assert.match(error, /Try again/);
  assert.doesNotMatch(error, /Download PDF|Preview PDF/);
});

test('the separate historical details page and route are removed', () => {
  assert.equal(fs.existsSync(require('node:path').join(__dirname, '../src/pages/adviser/Historical_Review.tsx')), false);
  const routes = fs.readFileSync(require('node:path').join(__dirname, '../src/routes/AppRoutes.tsx'), 'utf8');
  assert.doesNotMatch(routes, /HistoricalReview|path="history\/:id"/);
  assert.match(routes, /path="history"/);
});

test('review expansion mounts details only while open and ignores nested PDF toggle events', () => {
  const originalState = React.useState;
  let expanded = false;
  React.useState = () => [expanded, next => { expanded = next; }];
  try {
    let entry = HistoricalReviewEntry({ review: record });
    assert.equal(entry.props.children[1], false, 'collapsed reviews do not fetch details');
    const target = { open: true };
    entry.props.onToggle({ target, currentTarget: target });
    entry = HistoricalReviewEntry({ review: record });
    assert.equal(entry.props.children[1].type, HistoricalReviewContent);
    assert.equal(entry.props.children[1].props.review.id, 31);
    entry.props.onToggle({ target: {}, currentTarget: { open: false } });
    assert.equal(expanded, true, 'nested toggles do not close the review');
    const closed = { open: false };
    entry.props.onToggle({ target: closed, currentTarget: closed });
    assert.equal(HistoricalReviewEntry({ review: record }).props.children[1], false, 'collapse unmounts detail/PDF hooks for cleanup');
  } finally { React.useState = originalState; }
});
