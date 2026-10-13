const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
require.extensions['.css'] = () => {};
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { MemoryRouter, Routes, Route } = require('react-router');
const service = require('../src/services/publicRepositoryService.ts');
const { publicResearch } = require('../src/data/mock/public/publicResearch.ts');
const { ResearchResultItem } = require('../src/components/public/ResearchResultItem.tsx');
const PublicLayout = require('../src/layouts/PublicLayout.tsx').default;
const pages = {
  '/': require('../src/pages/public/HomePage.tsx').default,
  '/explore': require('../src/pages/public/ExploreResearchPage.tsx').default,
  '/search': require('../src/pages/public/AdvancedSearchPage.tsx').default,
  '/verify': require('../src/pages/public/QrVerificationPage.tsx').default,
  '/about': require('../src/pages/public/AboutPage.tsx').default,
};

function render(url) {
  const path = url.split('?')[0];
  return renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [url] },
    React.createElement(Routes, null, React.createElement(Route, { element: React.createElement(PublicLayout) },
      React.createElement(Route, { path, element: React.createElement(pages[path]) })))));
}
const count = (markup, pattern) => (markup.match(pattern) ?? []).length;

test('search combines free text, fields, department and year range', () => {
  assert.equal(service.searchPublicResearch({}).length, publicResearch.length);
  assert.ok(service.searchPublicResearch({ q: 'solar' }).every(record => /solar/i.test([record.title, record.abstract, ...record.keywords].join(' '))));
  const engineering = service.searchPublicResearch({ department: 'Engineering', yearFrom: '2025', yearTo: '2025' });
  assert.ok(engineering.length > 0 && engineering.every(record => record.department === 'Engineering' && record.year === 2025));
  assert.deepEqual(service.searchPublicResearch({ author: 'Arlene Tumanda' }).map(record => record.id), ['multigrade-reading-interventions-2015']);
  assert.equal(service.searchPublicResearch({ title: 'quadratic', department: 'Engineering' }).length, 0);
  const titles = service.searchPublicResearch({ sort: 'title' }).map(record => record.title);
  assert.deepEqual(titles, [...titles].sort((a, b) => a.localeCompare(b)));
});

test('statistics, collections and related research are derived from the records', () => {
  const stats = service.getRepositoryStatistics();
  assert.equal(stats.papers, publicResearch.length);
  assert.equal(service.getDepartmentCollections().reduce((total, item) => total + item.count, 0), publicResearch.length);
  const record = publicResearch[0];
  const related = service.getRelatedResearch(record);
  assert.ok(related.length > 0 && related.every(item => item.id !== record.id && item.department === record.department));
  assert.equal(service.findByRepositoryIdentifier(record.verificationCode.toLowerCase()).id, record.id);
  assert.equal(service.findByRepositoryIdentifier('EVSU-OC-0000-0000'), null);
});

test('the shared result item shows catalog metadata with a clamped abstract and accessible link', () => {
  const record = publicResearch.find(item => item.historical);
  const markup = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(ResearchResultItem, { record })));
  assert.match(markup, /<h3[^>]*class="public-result-title"><a href="\/explore\//);
  assert.ok(markup.includes(record.authors.join(', ') + ' · ' + record.year));
  assert.ok(markup.includes(record.department + ' · ' + record.program));
  assert.match(markup, /Historical record/);
  assert.match(markup, /public-result-abstract/);
  assert.match(markup, /aria-label="View research: /);
  assert.doesNotMatch(markup, /status-badge/);
});

test('every public page shares the header navigation and reuses the result component', () => {
  for (const url of Object.keys(pages)) {
    const markup = render(url);
    for (const label of ['Home', 'Browse Research', 'Advanced Search', 'QR Verification', 'About', 'Sign In']) assert.ok(markup.includes('>' + label + '</a>'), `${url}: ${label}`);
    assert.match(markup, /Eastern Visayas State University – Ormoc Campus/);
  }
  assert.equal(count(render('/'), /class="public-result"/g), 5);
  assert.equal(count(render('/explore'), /class="public-result"/g), 8);
  assert.match(render('/explore?page=2'), /9–16 of 16 results/);
  assert.equal(count(render('/search'), /class="public-result"/g), 0);
  assert.equal(count(render('/search?department=Education'), /class="public-result"/g), 4);
});

test('QR verification reports verified, revoked and missing identifiers', () => {
  const verified = publicResearch.find(record => record.verificationStatus === 'Verified' && !record.historical);
  const revoked = publicResearch.find(record => record.verificationStatus === 'Revoked');
  assert.match(render('/verify?code=' + verified.verificationCode), /Verified Repository Record/);
  const revokedMarkup = render('/verify?code=' + revoked.verificationCode);
  assert.match(revokedMarkup, /Verification Revoked or Invalid/);
  assert.match(revokedMarkup, /does not represent a new academic approval/);
  assert.match(render('/verify?code=EVSU-OC-1999-0001'), /Verification Not Found/);
});
