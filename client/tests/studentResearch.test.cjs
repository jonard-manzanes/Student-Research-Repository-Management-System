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
function renderPage(url) {
  return renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [url] }, React.createElement(Repository)));
}
test('repository query params combine filters and expose accessible advanced search state', () => {
  const collapsed = renderPage('/student/repository');
  assert.match(collapsed, /aria-expanded="false" aria-controls="student-repository-filters"/);
  assert.match(collapsed, /id="student-repository-filters"[^>]*hidden=""/);
  const filtered = renderPage('/student/repository?q=energy&department=Engineering&year=2026&access=Public');
  assert.match(filtered, /aria-expanded="true"/);
  assert.match(filtered, /1 research record found/);
  assert.match(filtered, /href="\/explore\/smart-campus-energy-analytics"/);
  assert.doesNotMatch(filtered, /href="\/explore\/energy-efficient-irrigation-model"/);
  assert.match(filtered, /id="student-repository-domain"[^>]*disabled=""/);
  assert.match(filtered, /No research domain data available/);
  assert.match(renderPage('/student/repository?q=energy&access=Institutional'), /No research found/);
});
