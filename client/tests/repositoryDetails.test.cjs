const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'), {
  compilerOptions: { module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX },
}).outputText,filename);
require.extensions['.css'] = () => {};
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { MemoryRouter, Routes, Route } = require('react-router');
const { ManuscriptResearch } = require('../src/components/student/ManuscriptResearch.tsx');
const { RepositoryMetadata } = require('../src/components/student/RepositoryMetadata.tsx');
const { PublicRepositoryContext } = require('../src/contexts/PublicRepositoryContext.tsx');
const { createPublicRepository } = require('../src/services/publicRepositoryService.ts');
const PublicDetail = require('../src/pages/public/ResearchDetailsPage.tsx').default;
const { publicResearch } = require('../src/data/mock/public/publicResearch.ts');
const render = element => renderToStaticMarkup(React.createElement(MemoryRouter,null,element));

test('student abstract preview retains all text and Show More / Less only changes the clamp', () => {
  const original = { state: React.useState, ref: React.useRef, effect: React.useEffect };
  const states = [];
  let index = 0;
  React.useState = initial => {
    const slot = index++;
    if (!(slot in states)) states[slot] = initial;
    return [states[slot], value => { states[slot] = typeof value === 'function' ? value(states[slot]) : value; }];
  };
  React.useRef = () => ({ current: null });
  React.useEffect = () => {};
  const abstract = 'Complete stored research abstract. '.repeat(40) + 'Final sentence preserved.';
  const tree = () => { index = 0; return ManuscriptResearch({ abstract, keywords: '["Solar energy","Long keyword value"]', clampAbstract: true }); };
  try {
    let children = tree().props.children;
    assert.equal(children[1].props.children, abstract);
    assert.equal(children[1].props.className, 'manuscript-abstract-clamped');
    assert.equal(children[2].props['aria-expanded'], false);
    assert.equal(children[2].props.children, 'Show More');
    children[2].props.onClick();
    children = tree().props.children;
    assert.equal(children[1].props.children, abstract);
    assert.equal(children[1].props.className, undefined);
    assert.equal(children[2].props['aria-expanded'], true);
    assert.equal(children[2].props.children, 'Show Less');
    assert.deepEqual(children[4].props.children.map(tag => tag.props.children), ['Solar energy', 'Long keyword value']);
    children[2].props.onClick();
    assert.equal(tree().props.children[1].props.className, 'manuscript-abstract-clamped');
  } finally { React.useState = original.state; React.useRef = original.ref; React.useEffect = original.effect; }
});

test('repository abstract/keyword states preserve available data without redundant empty messages', () => {
  const both = render(React.createElement(ManuscriptResearch,{repository:true,abstract:'Stored abstract',keywords:'["energy","methods"]'}));
  assert.match(both,/Stored abstract/);
  assert.match(both,/aria-label="Keywords"/);
  assert.doesNotMatch(both,/No abstract|No keywords/);
  const keywordsOnly = render(React.createElement(ManuscriptResearch,{repository:true,abstract:' ',keywords:'energy,methods'}));
  assert.match(keywordsOnly,/No abstract available\./);
  assert.match(keywordsOnly,/>energy</);
  const abstractOnly = render(React.createElement(ManuscriptResearch,{repository:true,abstract:'Stored abstract',keywords:null}));
  assert.match(abstractOnly,/Stored abstract/);
  assert.doesNotMatch(abstractOnly,/No keywords|<h3>|<ul/);
  const empty = render(React.createElement(ManuscriptResearch,{repository:true,abstract:null,keywords:'[]'}));
  assert.equal((empty.match(/<p>/g)||[]).length,1);
  assert.match(empty,/No abstract or keywords available\./);
  assert.doesNotMatch(empty,/<h3>|No keywords provided/);
  const workflow = render(React.createElement(ManuscriptResearch,{abstract:null,keywords:null}));
  assert.match(workflow,/No abstract provided/);
  assert.match(workflow,/No keywords provided/);
});

test('shared metadata keeps all authors in recorded order and adviser on the next row', () => {
  const markup = render(React.createElement(RepositoryMetadata,{authors:['Zoe Author','Ana Author'],year:2026,program:'Recorded Program',adviser:'Recorded Adviser',institutional:true}));
  assert.match(markup,/Authors:<\/strong> Zoe Author, Ana Author/);
  assert.match(markup,/>Institutional</);
  assert.ok(markup.indexOf('Recorded Program') < markup.indexOf('research-details-adviser'));
  assert.equal((markup.match(/Recorded Adviser/g)||[]).length,1);
  assert.doesNotMatch(markup,/Research Members|Lead author|Department|Approved/);
  const noBadge=render(React.createElement(RepositoryMetadata,{authors:[],institutional:false}));
  assert.doesNotMatch(noBadge,/Institutional/);
});

test('public details show a publication record with abstract, keyword navigation, citation and research information', () => {
  const record=publicResearch[0];
  const markup=renderToStaticMarkup(React.createElement(MemoryRouter,{initialEntries:['/explore/'+record.id]},React.createElement(Routes,null,
    React.createElement(Route,{path:'/explore/:id',element:React.createElement(PublicRepositoryContext.Provider,{value:createPublicRepository(publicResearch)},React.createElement(PublicDetail))}))));
  assert.ok(markup.indexOf('aria-label="Breadcrumb"') < markup.indexOf('<h1'));
  assert.ok(markup.includes(record.authors.join(', ')));
  assert.match(markup,/>Abstract</);
  assert.doesNotMatch(markup,/Research Information/);
  assert.ok(!markup.includes(record.adviser));
  assert.ok(!markup.includes(record.verificationCode));
  assert.doesNotMatch(markup,/<dt>Department<\/dt>/);
  assert.match(markup,/Copy citation/);
  assert.ok(markup.includes('href="/explore?q='+encodeURIComponent(record.keywords[0])+'"'));
});
