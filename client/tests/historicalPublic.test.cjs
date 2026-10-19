const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
require.extensions['.css'] = () => {};
for (const ext of ['.png', '.jpg', '.webp']) require.extensions[ext] = (module, filename) => { module.exports = filename; };
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { MemoryRouter, Routes, Route } = require('react-router');
const { PublicRepositoryContext } = require('../src/contexts/PublicRepositoryContext.tsx');
const { createPublicRepository } = require('../src/services/publicRepositoryService.ts');
const Details = require('../src/pages/public/ResearchDetailsPage.tsx').default;
const record = { id: '123', title: 'Historical Solar Research', authors: ['Original Author'], adviser: 'Original Adviser', headName: 'Original Head',
  abstract: 'Original abstract', keywords: ['energy'], department: 'Engineering', program: 'Engineering Program', year: 2020,
  historical: true, publicPdf: true, verificationCode: 'historical-code', archiveStatus: 'Archived', addedAt: '2026-10-19' };
function render(publicPdf) {
  const repository = createPublicRepository([{ ...record, publicPdf }]);
  return renderToStaticMarkup(React.createElement(PublicRepositoryContext.Provider, { value: repository },
    React.createElement(MemoryRouter, { initialEntries: ['/explore/123'] },
      React.createElement(Routes, null, React.createElement(Route, { path: '/explore/:id', element: React.createElement(Details) })))));
}
test('historical public details show original metadata and QR verification while restricting PDFs even with a legacy public flag', () => {
  const html = render(true);
  for (const text of ['Original Author', 'Original Adviser', 'Original Head', '2020', 'Engineering Program', 'Original abstract', 'energy', 'Authors:', 'Adviser: Original Adviser', 'Department Head: Original Head']) assert(html.includes(text), text);
  assert(!html.includes('View original PDF')); assert(!html.includes('Download original PDF')); assert(html.includes('Sign in'));
  assert(html.includes('/verify?code=historical-code'));
});
test('metadata-only historical records show institutional access instead of public PDF actions', () => {
  const html = render(false);
  assert(!html.includes('View original PDF')); assert(!html.includes('Download original PDF')); assert(html.includes('Sign in'));
});
test('historical records participate in existing search and filters by original contributor and year', () => {
  const repository = createPublicRepository([record]);
  assert.equal(repository.searchPublicResearch({ q: 'Original Head', year: '2020', department: 'Engineering', program: 'Engineering Program' }).length, 1);
  assert.equal(repository.searchPublicResearch({ year: '2021' }).length, 0);
  assert.deepEqual(repository.getPublicFilterOptions().years, [2020]);
});
