const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
require.extensions['.css'] = () => {};
const { formatApaAuthor, generateApaCitation, getStudentRepositoryCitation, copyApaCitation, copyRepositoryLink, getPermanentRepositoryUrl } = require('../src/utils/researchCitation.ts');
const authors = [{ id: 1, first_name: 'Maria Luisa', last_name: 'de la Cruz' }, { id: 2, first_name: 'Jean-Paul', last_name: 'Santos-García' }];
const metadata = { title: 'Energy monitoring in EVSU', authors, year: 2026, availability: 'unpublished', manuscriptType: 'Undergraduate thesis', institution: 'Recorded University' };

test('APA authors preserve surname particles, hyphens and stored order with initials and ampersands', () => {
  assert.equal(formatApaAuthor('Maria Luisa', 'de la Cruz'), 'de la Cruz, M. L.');
  assert.equal(formatApaAuthor('Jean-Paul', 'Santos-García'), 'Santos-García, J.-P.');
  assert.equal(formatApaAuthor(' ', 'Missing'), null);
  const citation = generateApaCitation(metadata);
  assert.equal(citation.text, 'de la Cruz, M. L., & Santos-García, J.-P. (2026). Energy monitoring in EVSU [Unpublished undergraduate thesis]. Recorded University.');
  assert.deepEqual(citation.notes, []);
  assert.equal(generateApaCitation({ ...metadata, authors: [authors[0], authors[0], authors[1]] }).text, citation.text);
});

test('APA includes all 20 authors or the first 19 and final author for 21+', () => {
  const many = Array.from({ length: 21 }, (_, i) => ({ id: i, first_name: 'Alex', last_name: 'Surname' + i }));
  const twenty = generateApaCitation({ ...metadata, authors: many.slice(0, 20) }).text;
  assert.match(twenty, /Surname18, A\., & Surname19, A\./);
  const twentyOne = generateApaCitation({ ...metadata, authors: many }).text;
  assert.match(twentyOne, /Surname18, A\., \. \. \. Surname20, A\./);
  assert.doesNotMatch(twentyOne, /Surname19|&/);
});

test('public repository citations use verified source/URL while institutional and unpublished works omit public URLs', () => {
  const citation = generateApaCitation({ ...metadata, availability: 'public_repository', repositoryName: 'Recorded Repository', repositoryUrl: 'https://research.example.edu/handle/123' });
  assert.match(citation.text, /\[Undergraduate thesis, Recorded University\]\. Recorded Repository\. https:\/\/research.example.edu\/handle\/123$/);
  assert.equal(citation.permanentUrl, 'https://research.example.edu/handle/123');
  const internal = generateApaCitation({ ...metadata, availability: 'institutional', repositoryName: 'Recorded Repository', repositoryUrl: 'https://research.example.edu/handle/123' });
  assert.match(internal.text, /Recorded Repository\.$/);
  assert.doesNotMatch(internal.text, /https?:|Unpublished/);
  assert.equal(internal.permanentUrl, null);
  for (const url of ['http://localhost:5173/student/repository/1', 'http://127.0.0.1/research', 'javascript:alert(1)', 'https://user:secret@research.example.edu/record']) assert.doesNotMatch(generateApaCitation({ ...metadata, availability: 'public_repository', repositoryUrl: url }).text, /https?:|javascript:/);
});

test('missing citation metadata uses title-first and n.d. without guessed names, institution or publication', () => {
  const citation = generateApaCitation({ title: 'Stored title', authors: [], availability: 'unknown' });
  assert.equal(citation.text, 'Stored title (n.d.). [Manuscript].');
  assert.ok(citation.notes.length > 0);
});

test('student repository citations match the public EVSU thesis format and link the public record', () => {
  const record = { id: 'classsync-2026', year: 2026, title: 'ClassSync: Development of a Web-Based Timetable Management System for Efficient Class Scheduling' };
  const members = [{ id: 1, first_name: 'aira sofia lim', last_name: 'SILVANO' }, { id: 2, first_name: 'Leo John Mendoza', last_name: 'Mabini' }, { id: 3, first_name: 'Franz Angelo Abad', last_name: 'Samson' }];
  const expected = 'Silvano, A. S. L., Mabini, L. J. M., & Samson, F. A. A. (2026). ClassSync: Development of a web-based timetable management system for efficient class scheduling [Undergraduate thesis, Eastern Visayas State University–Ormoc Campus]. EVSU Research Repository. https://repository.example.edu/explore/classsync-2026';
  const current = getStudentRepositoryCitation({ ...record, members }, 'https://repository.example.edu');
  assert.equal(current.text, expected);
  assert.equal(current.title, 'ClassSync: Development of a web-based timetable management system for efficient class scheduling');
  // Historical imports have no member accounts, only stored full names.
  const historical = getStudentRepositoryCitation({ ...record, members: [], authors: ['Aira Sofia Lim Silvano', 'Leo John Mendoza Mabini', 'Franz Angelo Abad Samson'] }, 'https://repository.example.edu');
  assert.equal(historical.text, expected);
  assert.equal(getStudentRepositoryCitation({ ...record, members: [], authors: ['Juan Dela Cruz Jr.', 'Pedro Reyes III'] }, 'http://localhost:5173').text,
    'Dela Cruz, J., Jr., & Reyes, P., III. (2026). ClassSync: Development of a web-based timetable management system for efficient class scheduling [Undergraduate thesis, Eastern Visayas State University–Ormoc Campus]. EVSU Research Repository.');
});

test('Copy APA writes the generated citation and reports clipboard errors without claiming success', async () => {
  const citation = generateApaCitation(metadata);
  let copied;
  await copyApaCitation(citation, { writeText: async value => { copied = value; } });
  assert.equal(copied, citation.text);
  await assert.rejects(copyApaCitation(citation, {}), /Clipboard unavailable/);
  await assert.rejects(copyApaCitation(citation, { writeText: async () => { throw new Error('Permission denied'); } }), /Copy unavailable/);
});

test('Copy APA button invokes Clipboard API and updates the live feedback region', async () => {
  const React = require('react');
  const { ResearchCitation } = require('../src/components/student/ResearchCitation.tsx');
  const originalState = React.useState, originalEffect = React.useEffect;
  const originalNavigator = Object.getOwnPropertyDescriptor(global, 'navigator');
  let feedback = '', copied = '', kind = 'success', slot = 0;
  React.useState = () => slot++ % 2 === 0 ? [feedback, value => { feedback = value; }] : [kind, value => { kind = value; }];
  React.useEffect = () => {};
  Object.defineProperty(global, 'navigator', { configurable: true, value: { clipboard: { writeText: async value => { copied = value; } } } });
  try {
    const citation = generateApaCitation(metadata);
    const tree = ResearchCitation({ citation });
    tree.props.action.props.children.props.onClick();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(copied, citation.text);
    assert.equal(feedback, 'APA citation copied.');
    const result = ResearchCitation({ citation });
    assert.equal(result.props.children.at(-1).props.kind, 'success');
    assert.equal(result.props.children.at(-1).props.message, 'APA citation copied.');
    global.navigator.clipboard.writeText = async () => { throw new Error('Denied'); };
    result.props.action.props.children.props.onClick();
    await new Promise(resolve => setImmediate(resolve));
    assert.match(feedback, /Copy unavailable/);
  } finally {
    React.useState = originalState; React.useEffect = originalEffect;
    if (originalNavigator) Object.defineProperty(global, 'navigator', originalNavigator); else delete global.navigator;
  }
});

test('permanent repository links reject local, signed and PDF download URLs', () => {
  for (const url of ['http://localhost:5173/record/1', 'http://192.168.1.5/record/1', 'http://10.0.0.2/record/1', 'http://[::1]/record/1', 'https://repository.example.edu/research.pdf', 'https://repository.example.edu/record/1/file', 'https://storage.example.edu/object?X-Amz-Signature=secret', 'https://repository.example.edu/record?token=secret', 'blob:https://repository.example.edu/123']) {
    assert.equal(getPermanentRepositoryUrl(url), null, url);
  }
  assert.equal(getPermanentRepositoryUrl('https://repository.example.edu/handle/123'), 'https://repository.example.edu/handle/123');
});

test('Copy Link writes only a valid public permalink and rejects missing or temporary URLs', async () => {
  const citation = generateApaCitation({ ...metadata, availability: 'public_repository', repositoryName: 'Recorded Repository', repositoryUrl: 'https://repository.example.edu/handle/123' });
  let copied;
  await copyRepositoryLink(citation, { writeText: async value => { copied = value; } });
  assert.equal(copied, 'https://repository.example.edu/handle/123');
  for (const url of [null, 'http://localhost:5173/record/1', 'https://storage.example.edu/file.pdf?X-Amz-Signature=secret']) {
    await assert.rejects(copyRepositoryLink({ ...citation, permanentUrl: url }, { writeText: async () => assert.fail('Invalid links must not be copied') }), /No permanent public/);
  }
  await assert.rejects(copyRepositoryLink(citation, { writeText: async () => { throw new Error('Denied'); } }), /Link copy unavailable/);
});

test('citation section has header actions, italic title, concise note and collapsed detailed warnings', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { ResearchCitation } = require('../src/components/student/ResearchCitation.tsx');
  const citation = getStudentRepositoryCitation({ id: '7', title: 'Recorded manuscript', members: authors, year: null });
  const markup = renderToStaticMarkup(React.createElement(ResearchCitation, { citation }));
  const complete = renderToStaticMarkup(React.createElement(ResearchCitation, { citation: getStudentRepositoryCitation({ id: '7', title: 'Recorded manuscript', members: authors, year: 2026 }) }));
  assert.match(complete, /<p class="student-citation-note">Permanent public link unavailable\.<\/p>/);
  assert.doesNotMatch(complete, /Citation details/);
  assert.match(markup, /<h2>Cite this Research<\/h2>/);
  assert.match(markup, /<em>Recorded manuscript<\/em>/);
  assert.match(markup, /<p class="student-citation-note">APA 7 draft · Verify incomplete citation details\. Permanent public link unavailable\.<\/p>/);
  assert.doesNotMatch(markup, /Copy Link/);
  assert.match(markup, /<details class="student-citation-details"><summary>Citation details/);
  assert.doesNotMatch(markup, /<details[^>]*open/);
  assert.ok(markup.indexOf('Copy APA') < markup.indexOf('student-citation-text'));

});

