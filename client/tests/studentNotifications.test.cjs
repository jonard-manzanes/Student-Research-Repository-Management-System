const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, filename);
}
require.extensions['.css'] = () => {};
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { MemoryRouter } = require('react-router');
const { uniqueStudentUpdates, studentNotificationContent, filterStudentUpdates } = require('../src/utils/studentNotifications.ts');
const event = { event_id: 'notification-10', manuscript_id: 101, title: 'Manuscript approved', description: 'Your manuscript was approved by the department head.', created_at: '2026-10-10T08:30:00Z', is_read: 0 };

test('deduplication uses source record identity and preserves separate approval events and read state', () => {
  const review = { ...event, event_id: 'review-20', title: 'Recorded manuscript', description: 'Department head review: approved', is_read: null };
  const activity = { ...event, event_id: 'activity-30', title: 'Recorded manuscript', description: 'Approved version 2.', is_read: null };
  const values = [event, { ...event }, review, activity];
  const unique = uniqueStudentUpdates(values);
  assert.deepEqual(unique, [event, review, activity]);
  assert.equal(unique[0], event);
  assert.equal(unique[0].is_read, 0);
  assert.equal(unique[0].created_at, event.created_at);
  assert.deepEqual(filterStudentUpdates(unique, 'unread'), [event]);
  assert.deepEqual(filterStudentUpdates(unique, 'read'), []);
  assert.equal(values.length, 4);
});

test('presentation shows a source event name and manuscript once without repeating identical descriptions', () => {
  const update = { ...event, event_id: 'review-20', title: 'Recorded manuscript', description: 'Department head review: approved' };
  assert.deepEqual(studentNotificationContent(update), { title: 'Department head review: approved', description: '', relatedTitle: 'Recorded manuscript' });
  const content = studentNotificationContent({ ...event, description: 'The adviser’s comments on "Recorded manuscript" are ready.' }, 'Recorded manuscript');
  assert.equal(content.description, 'The adviser’s comments on the manuscript are ready.');
  assert.equal(content.relatedTitle, 'Recorded manuscript');
  assert.equal(update.title, 'Recorded manuscript');
});

const auth = require('../src/hooks/useAuth.ts');
const resources = require('../src/hooks/useStudentResource.ts');
const Page = require('../src/pages/student/Notification.tsx').default;
function render(resource, filter = 'all', component = Page) {
  const originals = { auth: auth.useAuth, resource: resources.useStudentResource, state: React.useState };
  auth.useAuth = () => ({ token: 'test-token' });
  resources.useStudentResource = () => ({ isLoading: false, refresh() {}, ...resource });
  React.useState = () => [filter, () => {}];
  try { return renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(component))); }
  finally { auth.useAuth = originals.auth; resources.useStudentResource = originals.resource; React.useState = originals.state; }
}
test('notification rows retain navigation, compact unread semantics, count, filters and loading/error/empty states', () => {
  const data = { updates: [event, { ...event }], recentManuscripts: [{ id: 101, title: 'Recorded manuscript' }] };
  const markup = render({ data });
  assert.match(markup, /1 notification/);
  assert.doesNotMatch(markup, />Refresh<|Manuscript update|Up to eight|notification-read-state/);
  assert.equal((markup.match(/Recorded manuscript/g) || []).length, 2); // Visible text and native full-title tooltip.
  assert.equal((markup.match(/<a\b/g) || []).length, 1);
  assert.match(markup, /href="\/student\/manuscripts\/101"/);
  assert.match(markup, /notification-unread-dot/);
  assert.match(markup, /notification-timestamp/);
  assert.doesNotMatch(markup, /Notification center/);
  assert.ok(markup.indexOf('notification-result-count') < markup.indexOf('Notification filters'));
  assert.match(render({ data }, 'read'), /0 notifications/);
  assert.match(render({ data }, 'read'), /No read notifications/);
  assert.match(render({ isLoading: true }), /Loading your notifications/);
  assert.match(render({ error: 'Offline' }), /Offline/);
  assert.match(render({ error: 'Offline' }), /Try again/);
  assert.doesNotMatch(render({ data: { ...data, updates: [{ ...event, manuscript_id: null }] } }), /<a\b/);
});

test('adviser notifications share student UI and use recorded review updates without inventing read state', () => {
  const AdviserPage = require('../src/pages/adviser/Notifications.tsx').default;
  const data = { manuscripts: [{ id:101, title:'Recorded submission', version_created_at:'2026-10-12', submitted_at:'2026-10-10' }] };
  const markup = render({data}, 'all', AdviserPage);
  assert.match(markup, /1 notification/);
  assert.match(markup, /student-notification-center/);
  assert.match(markup, /href="\/adviser\/reviews\/101"/);
  assert.match(markup, /Recorded submission/);
  assert.doesNotMatch(markup, /notification-unread-dot|Mark as read/);
  assert.match(render({data}, 'unread', AdviserPage), /No unread notifications/);
  assert.match(render({data}, 'read', AdviserPage), /No read notifications/);
});
