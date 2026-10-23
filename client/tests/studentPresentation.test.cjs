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
const { MemoryRouter } = require('react-router');
const { AuthContext } = require('../src/contexts/AuthContextStore.ts');
const resource = require('../src/hooks/useStudentResource.ts');
const Dashboard = require('../src/pages/student/Dashboard.tsx').default;
const action = (id, status, due_date) => Object.freeze({ id, title: 'Research ' + id, status, due_date, remarks: null, permissions: { canEditDraft: status === 'draft' } });
function render(data) {
  const original = resource.useStudentResource;
  resource.useStudentResource = () => ({ data, isLoading: false, error: '', refresh() {} });
  try {
    return renderToStaticMarkup(React.createElement(MemoryRouter, null,
      React.createElement(AuthContext.Provider, { value: { token: null, user: null } }, React.createElement(Dashboard))));
  } finally { resource.useStudentResource = original; }
}
const summary = { total: 3, submitted: 2, drafts: 1, pendingReviews: 0, requiringRevision: 2, approved: 0, archived: 0 };
test('dashboard prioritizes revisions and earlier deadlines without changing server order or destinations', () => {
  const requiredActions = Object.freeze([action(1, 'draft', null), action(2, 'revision_required', '2099-12-10'), action(3, 'department_head_revision_required', '2099-12-01')]);
  const html = render({ summary, requiredActions, updates: [] });
  assert(html.indexOf('Research 3') < html.indexOf('Research 2'));
  assert(html.indexOf('Research 2') < html.indexOf('Research 1'));
  assert(html.includes('href="/student/submit?draft=1"'));
  assert(html.includes('href="/student/manuscripts/3#revision-requests"'));
  assert(html.includes('dateTime="2099-12-01"'));
  assert(html.includes('student-summary-attention'));
  assert.deepEqual(requiredActions.map(item => item.id), [1, 2, 3]);
});
test('dashboard does not invent deadlines, required actions or unread activity in an empty response', () => {
  const html = render({ summary: { ...summary, requiringRevision: 0 }, requiredActions: [], updates: [] });
  assert(html.includes('No required actions'));
  assert(html.includes('No updates yet'));
  assert(!html.includes('student-action-deadline'));
  assert(!html.includes('student-summary-attention'));
});
