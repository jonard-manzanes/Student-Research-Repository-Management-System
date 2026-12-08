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
const { MemoryRouter } = require('react-router');
const { StudentResearchCard } = require('../src/components/student/StudentResearchCard.tsx');
const Repository = require('../src/pages/student/Research_Repository.tsx').default;
const Detail = require('../src/pages/student/Repository_Detail.tsx').default;
const { AuthContext } = require('../src/contexts/AuthContextStore.ts');
const resources = require('../src/hooks/useStudentResource.ts');
const { filterStudentResearch, studentResearchFilterOptions } = require('../src/utils/studentResearch.ts');
const emptyFilters = { program: '', department: '', year: '', domain: '', access: '' };
const record = {
  id: 'test-study', title: 'Energy monitoring', status: 'Restricted', year: 2026,
  domain: 'Sustainability', department: 'Engineering', program: 'Electrical Engineering',
  authors: ['Author One', 'Author Two', 'Author Three', 'Author Four', 'Author Five'],
  keywords: ['meters', 'campus', 'sensors', 'efficiency'], abstract: 'A study of electricity consumption.',
};
function renderCard(value) {
  return renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(StudentResearchCard, { record: value })));
}
test('research cards have one native details link, limited authors and keywords, and preserved access labels', () => {
  const markup = renderCard(record);
  assert.equal((markup.match(/<a\b/g) || []).length, 1);
  assert.match(markup, /href="\/explore\/test-study"/);
  assert.match(markup, /aria-label="Open research: Energy monitoring"/);
  assert.match(markup, /2026 · Sustainability/);
  assert.match(markup, /Author One · Author Two · Author Three/);
  assert.match(markup, /\+2 more/);
  assert.doesNotMatch(markup, /Author Four|Author Five|efficiency|Related research|View details|<button|download/);
  assert.equal((markup.match(/<li>/g) || []).length, 3);
  assert.match(markup, /student-research-preview/);
  assert.match(markup, />Institutional</);
  assert.match(renderCard({ ...record, status: 'Public' }), />Public</);
  assert.equal(record.status, 'Restricted');
});
test('sparse research metadata is omitted without fabricated placeholders', () => {
  const markup = renderCard({ id: 'sparse', title: 'Sparse study', status: 'Public' });
  assert.doesNotMatch(markup, /student-research-authors|student-research-program|student-research-preview|student-research-keywords|undefined|null|Not assigned|Unknown|N\/A/);
  assert.match(markup, /Sparse study/);
  const blank = renderCard({ ...record, authors: [' ', ''], keywords: [' ', ''], program: ' ', abstract: ' ', domain: ' ' });
  assert.doesNotMatch(blank, /student-research-authors|student-research-program|student-research-preview|student-research-keywords/);
});
test('search and all advanced filters intersect without losing hidden authors or keywords', () => {
  const records = [record, { ...record, id: 'other', status: 'Public', year: 2025 }];
  const filters = { program: record.program, department: record.department, year: '2026', domain: record.domain, access: 'Institutional' };
  assert.deepEqual(filterStudentResearch(records, 'AUTHOR FIVE efficiency', filters), [record]);
  for (const key of Object.keys(filters)) assert.deepEqual(filterStudentResearch(records, 'energy', { ...filters, [key]: 'unmatched' }), []);
  assert.deepEqual(filterStudentResearch(records, 'missing term', filters), []);
  assert.deepEqual(filterStudentResearch(records, '   ', emptyFilters), records);
  assert.equal(records[0], record);
});
test('filter options use supplied metadata only and keep missing domains unavailable', () => {
  const records = [record, { id: 'sparse', title: 'Sparse study', status: 'Public' }, { ...record, id: 'earlier', year: 2025 }];
  assert.deepEqual(studentResearchFilterOptions(records, 'year'), ['2026', '2025']);
  assert.deepEqual(studentResearchFilterOptions(records, 'program'), [record.program]);
  assert.deepEqual(studentResearchFilterOptions(records, 'access'), ['Institutional', 'Public']);
  assert.deepEqual(studentResearchFilterOptions([{ id: 'sparse', title: 'Sparse study', status: 'Public' }], 'domain'), []);
});
function renderPage(url, data = { items: [{ ...record, id: '101', domain: null }], pagination: { total: 1, page: 1, totalPages: 1 }, filters: { program: [record.program], department: [record.department], year: ['2026'], domain: [], access: ['Institutional'] } }, resource = {}, component = Repository) {
  const original = resources.useStudentResource;
  resources.useStudentResource = () => ({ data, isLoading: false, error: '', refresh() {}, ...resource });
  try { return renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [url] },
    React.createElement(AuthContext.Provider, { value: { token: 'student-token' } }, React.createElement(component)))); }
  finally { resources.useStudentResource = original; }
}
test('repository query params combine filters and expose accessible advanced search state', () => {
  const collapsed = renderPage('/student/repository');
  assert.match(collapsed, /aria-expanded="false" aria-controls="student-repository-filters"/);
  assert.match(collapsed, /id="student-repository-filters"[^>]*hidden=""/);
  const filtered = renderPage('/student/repository?q=energy&department=Engineering&year=2026&access=Institutional');
  assert.match(filtered, /aria-expanded="true"/);
  assert.match(filtered, /1 research record found/);
  assert.match(filtered, /href="\/student\/repository\/101"/);
  assert.doesNotMatch(filtered, /href="\/explore\//);
  assert.match(filtered, /id="student-repository-domain"[^>]*disabled=""/);
  assert.match(filtered, /No research domain data available/);
  assert.match(filtered, /Research year/);
  assert.doesNotMatch(filtered, /Publication year/);
  assert.match(renderPage('/student/repository?q=energy&access=Institutional', { items: [], pagination: { total: 0, totalPages: 0 }, filters: {} }), /No research found/);
});

test('repository has honest loading, retry, empty states and server totals/pagination', () => {
  assert.match(renderPage('/student/repository', null, { isLoading: true }), /Loading research repository/);
  const error = renderPage('/student/repository', null, { error: 'Access denied' });
  assert.match(error, /Access denied/);
  assert.match(error, /Try again/);
  assert.doesNotMatch(error, /Energy monitoring/);
  const data = { items: [], filters: {}, pagination: { total: 0, page: 1, pageSize:7, totalPages: 0 } };
  assert.match(renderPage('/student/repository', data), /No approved or archived research/);
  assert.match(renderPage('/student/repository', { ...data, items: [record], pagination: { total: 21, page: 1, pageSize:7, totalPages: 3 } }), /Showing 1–7 of 21 research records/);
  assert.match(renderPage('/student/repository', { ...data, items: [record], pagination: { total: 21, page: 1, pageSize:7, totalPages: 3 } }), /aria-label="Page 3"/);
});

test('repository details are read-only and show real members and protected PDF actions', () => {
  const data = { ...record, manuscript_status: 'approved', current_version: 2, adviser: 'Recorded Adviser', file_name: 'research-v2.pdf', members: [{ id: 1, first_name: 'Actual', last_name: 'Author', is_lead: 1 }] };
  const markup = renderPage('/student/repository/101', data, {}, Detail);
  for (const value of ['Recorded Adviser', 'Actual Author', 'Authors:', 'Download PDF', 'Preview PDF', 'Read-only', '2026', 'Cite this Research', 'Copy APA', 'Abstract and keywords', 'Research Document']) assert.ok(markup.includes(value), value);
  assert.doesNotMatch(markup, /Research information|<dt>Department|<dt>Adviser|<dt>Status|>Approved</);
  assert.equal((markup.match(/Recorded Adviser/g) || []).length, 1);
  assert.doesNotMatch(markup, /Lead author|student-repository-lead/);
  assert.match(markup, /aria-label="Breadcrumb"/);
  assert.doesNotMatch(markup, /Back to Research Repository/);
  assert.equal((markup.match(/Electrical Engineering/g) || []).length, 1);
  assert.equal((markup.match(/Actual Author/g) || []).length, 1);
  assert.match(markup, /Institution is unavailable/);
  assert.doesNotMatch(markup, /<textarea|Send request|Approve and forward|Publication year/);
  assert.match(renderPage('/student/repository/999', null, { error: 'Research not found' }, Detail), /Research unavailable/);
});

test('student repository tables combine authors and year beneath titles and keep institutional details links', () => {
 const markup=renderPage('/student/repository');
 for(const value of ['Research List','Academic Unit','Research Title','Actions','admin-table','Rows per page']) assert(markup.includes(value),value);
 assert(markup.indexOf('Energy monitoring')<markup.indexOf('Author One'));
 assert(markup.includes('href="/student/repository/101"'));
 assert(!markup.includes('student-research-preview'));
 const sparse=renderPage('/student/repository',{items:[{id:'102',title:'Stored title',manuscript_status:'archived',status:'Restricted',authors:['Actual Author'],year:2025,program:'Engineering',abstract:null}],filters:{},pagination:{page:1,pageSize:7,total:1,totalPages:1}});
 assert(sparse.includes('href="/student/repository/102"'));assert(sparse.includes('Archived'));assert(!sparse.includes('Published'));
});

test('research details gracefully handle missing abstract, keywords, academic metadata and author names', () => {
  const markup = renderPage('/student/repository/102', { id: '102', title: 'Sparse manuscript', status: 'Restricted', manuscript_status: 'archived', members: [], year: null, program: null, keywords: [], abstract: null, current_version: 1, file_name: null }, {}, Detail);
  for (const value of ['Authors not recorded', 'Year not recorded', 'Program not recorded', 'No abstract or keywords available.', 'No PDF recorded', 'n.d.']) assert.ok(markup.includes(value), value);
  assert.doesNotMatch(markup, /No keywords provided|No abstract provided|>Archived</);
  assert.doesNotMatch(markup, /undefined|vnull|Download PDF|Preview PDF|https?:\/\//);
});

test('repository services send student bearer identity, combined SQL filters and protected PDF requests', async () => {
  const api = require('../src/services/studentRepositoryService.ts');
  const originalFetch = global.fetch;
  const controller = new AbortController();
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push(new URL(url));
    assert.equal(options.headers.Authorization, 'Bearer student-token');
    assert.equal(options.signal, controller.signal);
    assert.equal(options.cache, 'no-store');
    return String(url).endsWith('/file') ? new Response('%PDF-test', { headers: { 'Content-Type': 'application/pdf' } }) : new Response(JSON.stringify({ success: true, data: record }));
  };
  try {
    await api.getStudentRepository('student-token', { ...emptyFilters, search: 'AI & energy', program: 'Electrical Engineering', page: 2, pageSize: 20 }, controller.signal);
    await api.getStudentRepositoryRecord('student-token', '101', controller.signal);
    await api.getStudentRepositoryPdf('student-token', 101, controller.signal);
    assert.equal(calls[0].pathname, '/api/student/repository');
    assert.equal(calls[0].searchParams.get('search'), 'AI & energy');
    assert.equal(calls[0].searchParams.get('program'), 'Electrical Engineering');
    assert.equal(calls[0].searchParams.get('page'), '2');
    assert.equal(calls[1].pathname, '/api/student/repository/101');
    assert.equal(calls[2].pathname, '/api/student/repository/101/file');
    await assert.rejects(api.getStudentRepositoryRecord(null, '101'), /session/);
    global.fetch = async () => new Response(JSON.stringify({ success: false, message: 'Research unavailable' }), { status: 404 });
    await assert.rejects(api.getStudentRepositoryRecord('student-token', '999'), /Research unavailable/);
    await assert.rejects(api.getStudentRepositoryPdf('student-token', 999), /Research unavailable/);
  } finally { global.fetch = originalFetch; }
});
