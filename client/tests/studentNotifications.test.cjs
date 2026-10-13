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

  try { return renderToStaticMarkup(React.createElement(MemoryRouter, {initialEntries:['/?state='+filter]}, React.createElement(component))); }
  finally { auth.useAuth = originals.auth; resources.useStudentResource = originals.resource; React.useState = originals.state; }
}
test('notification rows retain navigation, compact unread semantics, count, filters and loading/error/empty states', () => {
  const data = { items: [{...event,id:10,manuscript_title:'Recorded manuscript'}], unreadCount:1, pagination:{page:1,pageSize:10,total:1,totalPages:1} };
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
  assert.match(render({ data:{...data,items:[],pagination:{...data.pagination,total:0}} }, 'read'), /0 notifications/);
  assert.match(render({ data:{...data,items:[],pagination:{...data.pagination,total:0}} }, 'read'), /No read notifications/);
  assert.match(render({ isLoading: true }), /Loading your notifications/);
  assert.match(render({ error: 'Offline' }), /Offline/);
  assert.match(render({ error: 'Offline' }), /Try again/);
  assert.doesNotMatch(render({ data: { ...data, items: [{ ...event, id:10, manuscript_id: null }] } }), /<a\b/);
});

test('adviser notifications share student UI with stored notifications and read actions', () => {
  const AdviserPage = require('../src/pages/adviser/Notifications.tsx').default;
  const data = { items: [{...event,id:10,title:'Recorded submission'}], unreadCount:1, pagination:{page:1,pageSize:10,total:1,totalPages:1} };
  const markup = render({data}, 'all', AdviserPage);
  assert.match(markup, /1 notification/);
  assert.match(markup, /student-notification-center/);
  assert.match(markup, /href="\/adviser\/reviews\/101"/);
  assert.match(markup, /Recorded submission/);
  assert.match(markup, /notification-unread-dot/);assert.match(markup, /Mark as read/);assert.match(markup, /Mark all as read/);
  assert.match(render({data:{...data,items:[],pagination:{...data.pagination,total:0}}}, 'unread', AdviserPage), /No unread notifications/);
  assert.match(render({data:{...data,items:[],pagination:{...data.pagination,total:0}}}, 'read', AdviserPage), /No read notifications/);
});

test('student/adviser notification API preserves filters, authentication, cancellation and read mutations',async()=>{
  const api=require('../src/services/userNotificationService.ts'),old=global.fetch,calls=[],controller=new AbortController();
  global.fetch=async(url,options)=>{calls.push({url:String(url),options});return new Response(JSON.stringify({success:true,data:{updated:1}}));};
  try{
    for(const state of ['all','unread','read'])await api.getUserNotifications('user-token',state,2,controller.signal);
    await api.markUserNotificationsRead('user-token',10);await api.markUserNotificationsRead('user-token');
    for(let i=0;i<3;i++){assert(calls[i].url.includes('state='+['all','unread','read'][i]));assert(calls[i].url.includes('page=2'));assert.equal(calls[i].options.signal,controller.signal);}
    assert(calls[3].url.endsWith('/api/notifications/10/read'));assert(calls[4].url.endsWith('/api/notifications/read-all'));
    for(const call of calls){assert.equal(call.options.headers.Authorization,'Bearer user-token');assert.equal(call.options.cache,'no-store');}
    assert.equal(calls[3].options.method,'PATCH');assert.equal(calls[4].options.method,'PATCH');
    global.fetch=async()=>new Response(JSON.stringify({success:false,message:'Notification not found.'}),{status:404});
    await assert.rejects(()=>api.markUserNotificationsRead('user-token',99),/Notification not found/);
  }finally{global.fetch=old;}
});
