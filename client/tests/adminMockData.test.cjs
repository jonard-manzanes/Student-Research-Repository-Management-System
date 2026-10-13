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
const mock = require('../src/data/mock/admin/index.ts');
const store = require('../src/data/mock/admin/store.ts');
const stats = require('../src/utils/adminStats.ts');
const { validateUserInput } = require('../src/utils/adminForms.ts');

const render = page => renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(require('../src/pages/administrator/' + page + '.tsx').default)));

test('sample volumes stay within the requested ranges', () => {
  assert.ok(mock.mockUsers.length >= 30 && mock.mockUsers.length <= 50);
  assert.ok(mock.mockManuscripts.length >= 40 && mock.mockManuscripts.length <= 60);
  assert.ok(mock.mockActivityLogs.length >= 50 && mock.mockActivityLogs.length <= 100);
  for (const role of ['student', 'adviser', 'department_head', 'administrator']) assert.ok(mock.mockUsers.some(user => user.role === role), role);
  for (const status of stats.adminManuscriptStatuses) assert.ok(mock.mockManuscripts.some(item => item.status === status), status);
});

test('records reference existing users, programs and manuscripts', () => {
  const userIds = new Set(mock.mockUsers.map(user => user.id));
  const manuscriptIds = new Set(mock.mockManuscripts.map(item => item.id));
  assert.equal(new Set(mock.mockUsers.map(user => user.email)).size, mock.mockUsers.length);
  assert.ok(mock.mockUsers.every(user => user.email.endsWith('@demo.evsu.edu.ph')));
  for (const manuscript of mock.mockManuscripts) {
    const program = mock.mockPrograms.find(item => item.id === manuscript.programId);
    assert.equal(program.departmentId, manuscript.departmentId);
    manuscript.authorIds.forEach(id => assert.ok(userIds.has(id), id));
    assert.equal(manuscript.qrId !== null, manuscript.qrStatus === 'Valid');
    if (manuscript.qrId) assert.match(manuscript.qrId, /^DEMO-QR-/);
  }
  for (const log of mock.mockActivityLogs) {
    if (log.userId) assert.ok(userIds.has(log.userId), log.id);
    if (log.targetType === 'Manuscript') assert.ok(manuscriptIds.has(log.targetId), log.id);
    if (log.targetType === 'User') assert.ok(userIds.has(log.targetId), log.id);
    assert.ok(log.timestamp <= mock.MOCK_NOW, log.id);
  }
  mock.mockPreservationRecords.forEach(record => assert.ok(manuscriptIds.has(record.manuscriptId)));
});

test('dashboard figures and alerts are derived from the records', () => {
  const state = store.getAdminMockState();
  const summary = stats.dashboardStats(state);
  assert.equal(summary.totalUsers, state.users.length);
  assert.equal(summary.approved + summary.inWorkflow, state.manuscripts.length);
  assert.equal(stats.manuscriptsByDepartment(state).reduce((total, row) => total + row.count, 0), state.manuscripts.length);
  const alerts = stats.buildAdminAlerts(state);
  assert.equal(summary.pendingIssues, alerts.length);
  assert.equal(alerts.filter(alert => alert.kind === 'integrity').length, state.preservation.filter(record => record.integrityStatus === 'Failed').length);
  assert.equal(alerts.filter(alert => alert.kind === 'qr').length, state.manuscripts.filter(item => item.qrStatus === 'Generation failed').length);
  for (const kind of ['integrity', 'archival', 'qr', 'backup']) assert.ok(alerts.some(alert => alert.kind === kind), kind);
  const preservation = stats.preservationStats(state);
  assert.equal(preservation.verified + preservation.pending + preservation.failed, state.preservation.length);
  assert.equal(preservation.latestBackup.status, 'Completed');
});

test('session actions update state and append read-only demo log entries', () => {
  store.resetAdminMockState();
  const before = store.getAdminMockState();
  const user = store.adminMockActions.addUser({ firstName: 'Test', lastName: 'Account', email: 'test.account@demo.evsu.edu.ph', role: 'adviser', departmentId: 'dept-it', programId: null, status: 'Active' });
  store.adminMockActions.setUserStatus(user.id, 'Inactive');
  let state = store.getAdminMockState();
  assert.equal(state.users.length, before.users.length + 1);
  assert.equal(state.users.find(item => item.id === user.id).status, 'Inactive');
  assert.equal(state.logs[0].action, 'Account deactivated');
  assert.match(state.logs[0].details, /^Demo operation:/);
  assert.ok(state.logs[0].timestamp > state.logs[2].timestamp);

  const imported = store.adminMockActions.importManuscript({ title: 'A Sample Imported Study for Testing', authors: ['Juan Dela Cruz'], adviserName: 'Not recorded', programId: 'prog-bsit', academicYear: '2024-2025', abstract: 'Abstract.', keywords: ['testing'], fileName: 'sample.pdf', fileSizeMb: 2 });
  store.adminMockActions.archiveManuscript(imported.id);
  state = store.getAdminMockState();
  assert.equal(state.manuscripts[0].repositoryStatus, 'Archived');
  assert.equal(state.preservation.find(record => record.manuscriptId === imported.id).integrityStatus, 'Verified');
  assert.equal(before.manuscripts.length + 1, state.manuscripts.length);
  store.resetAdminMockState();
  assert.equal(store.getAdminMockState().users.length, before.users.length);
});

test('user form validation rejects duplicates and missing structure', () => {
  const users = mock.mockUsers;
  const base = { firstName: 'Ana', lastName: 'Reyes', email: 'ana.reyes@demo.evsu.edu.ph', role: 'student', departmentId: 'dept-it', programId: 'prog-bsit', status: 'Active' };
  assert.equal(validateUserInput(base, users), null);
  assert.match(validateUserInput({ ...base, email: users[0].email }, users), /already uses/);
  assert.equal(validateUserInput({ ...base, email: users[0].email }, users, users[0].id), null);
  assert.match(validateUserInput({ ...base, programId: null }, users), /program/);
  assert.equal(validateUserInput({ ...base, role: 'administrator', departmentId: null, programId: null }, users), null);
});

test('every administrator page renders sample records', () => {
  store.resetAdminMockState();
  const first = store.getAdminMockState();
  const pages = {
    Dashboard: ['Total users', String(first.users.length), 'System alerts', 'File integrity check failed'],
    User_Management: ['Accounts', first.users[0].email, 'Page 1 of'],
    Repository_Management: ['Import existing manuscript', 'Under Adviser Review', 'Page 1 of'],
    Digital_Preservation: ['Total archived manuscripts', 'Backup history', 'In Progress'],
    Activity_Logs: ['Audit events', first.logs[0].action, 'Page 1 of'],
    System_Settings: ['EVSU Research Repository', 'Ormoc Campus', 'Role-based permissions'],
    QR_Verification: ['DEMO-QR-', 'Generation failed'],
  };
  for (const [page, expected] of Object.entries(pages)) {
    const html = render(page);
    assert.match(html, /Demo data/, page);
    expected.forEach(text => assert.ok(html.includes(text.replaceAll('&', '&amp;')), `${page}: ${text}`));
  }
});
