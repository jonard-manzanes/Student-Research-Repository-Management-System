const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
require.extensions['.css'] = () => {};
for (const extension of ['.jpg', '.webp']) require.extensions[extension] = (module, filename) => { module.exports = filename; };
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { MemoryRouter, Routes, Route } = require('react-router');
const { createPublicRepository, loadPublicRepository } = require('../src/services/publicRepositoryService.ts');
const { PublicRepositoryContext } = require('../src/contexts/PublicRepositoryContext.tsx');
const { publicResearch } = require('../src/data/mock/public/publicResearch.ts');
const service = createPublicRepository(publicResearch);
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
    React.createElement(Routes, null, React.createElement(Route, { element: React.createElement(PublicRepositoryContext.Provider, { value: service }, React.createElement(require('react-router').Outlet)) },
      React.createElement(Route, { path, element: React.createElement(pages[path]) })))));
}
const count = (markup, pattern) => (markup.match(pattern) ?? []).length;

test('public catalog loads database metadata and never substitutes samples on empty or failed responses', async () => {
  const original = global.fetch;
  try {
    global.fetch = async (url, options) => {
      assert.match(url, /\/api\/public\/repository$/);
      assert.equal(options.cache, 'no-store');
      assert.equal(options.headers, undefined);
      return { ok: true, json: async () => ({ success: true, data: [] }) };
    };
    assert.deepEqual(await loadPublicRepository(), []);
    assert.equal(createPublicRepository([]).getRepositoryStatistics().papers, 0);
    global.fetch = async () => ({ ok: false, json: async () => ({ success: false, message: 'Unavailable' }) });
    await assert.rejects(loadPublicRepository(), /Unavailable/);
  } finally { global.fetch = original; }
});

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
  const markup = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(PublicLayout)));
  for (const label of ['Home', 'Browse Research', 'Advanced Search', 'Verify', 'About', 'Sign In']) assert.ok(markup.includes('>' + label + '</a>'));
  assert.match(markup, /Loading research repository/);
  assert.doesNotMatch(markup, /class="public-result"/);
  assert.equal(count(render('/'), /class="public-result"/g), 5);
  assert.equal(count(render('/explore'), /class="public-result"/g), 8);
  assert.match(render('/explore?page=2'), /9–16 of 16 results/);
  assert.equal(count(render('/search'), /class="public-result"/g), 0);
  assert.equal(count(render('/search?department=Education'), /class="public-result"/g), 4);
});

test('verification checks the database rather than sample identifiers', () => {
  assert.match(render('/verify?code=sample'), /Checking repository record/);
  assert.doesNotMatch(render('/verify?code=sample'), /Verified Repository Record/);
});

 test('campus photography stays on Home and About with responsive sources and accessible branding', () => {
  for (const url of ['/', '/about']) {
    const markup = render(url);
    assert.match(markup, /alt="EVSU Ormoc Campus main building"/);
    assert.match(markup, /srcSet="[^"]*960w[^"]*1920w"/);
    assert.match(markup, /public-campus-overlay/);
  }
  for (const url of ['/explore', '/search', '/verify']) assert.doesNotMatch(render(url), /EVSU Ormoc Campus main building/);
  assert.doesNotMatch(render('/verify'), /public-verification-scene|public-verification-card/);
  assert.doesNotMatch(render('/verify'), /alt="Eastern Visayas State University seal"/);
  const layout = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(PublicLayout)));
  assert.equal(count(layout, /alt="Eastern Visayas State University seal"/g), 2);
});
