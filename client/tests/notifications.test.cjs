const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
require.extensions['.css'] = () => {};
const React = require('react');
const service = require('../src/services/notificationService.ts');
const { NotificationViewport, NotificationMessage } = require('../src/components/Notifications.tsx');
afterEach(() => service.clearNotifications());

for (const [kind, duration] of [['success',4000],['error',6000],['warning',5000],['info',4000]]) {
  test(kind + ' dismisses at exactly ' + duration + ' milliseconds', context => {
    context.mock.timers.enable({ apis: ['setTimeout'] });
    let dismissed = 0;
    service.showNotification(kind, 'Recorded action', () => dismissed++);
    context.mock.timers.tick(duration - 1);
    assert.equal(service.getNotifications().length, 1);
    context.mock.timers.tick(1);
    assert.equal(service.getNotifications().length, 0);
    assert.equal(dismissed, 1);
  });
}

test('duplicate messages share a timer, manual close cancels it and retry can display the same message again', context => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  let first = 0, second = 0;
  const id = service.showNotification('error', 'Could not save.', () => first++);
  context.mock.timers.tick(2000);
  assert.equal(service.showNotification('error', 'Could not save.', () => second++), id);
  assert.equal(service.getNotifications().length, 1);
  service.dismissNotification(id);
  context.mock.timers.tick(10000);
  assert.equal(first, 1);
  assert.equal(second, 1);
  assert.notEqual(service.showNotification('error', 'Could not save.'), id);
});

test('unmounting one duplicate source retains the other; last unmount removes its timer without notifying stale owners', context => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const first = () => assert.fail('unmounted callback');
  let called = 0;
  const second = () => called++;
  const id = service.showNotification('info', 'Copied.', first);
  service.showNotification('info', 'Copied.', second);
  service.releaseNotification(id, first);
  assert.equal(service.getNotifications().length, 1);
  service.releaseNotification(id, second);
  context.mock.timers.tick(10000);
  assert.equal(called, 0);
  assert.equal(service.getNotifications().length, 0);
});

test('viewport exposes live announcements without close controls', context => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const original = React.useSyncExternalStore;
  React.useSyncExternalStore = (_, snapshot) => snapshot();
  try {
    service.showNotification('success', 'Saved.');
    service.showNotification('error', 'Failed.');
    const items = NotificationViewport().props.children;
    assert.equal(items[0].props.children.props.role, 'status');
    assert.equal(items[1].props.children.props.role, 'alert');
    assert.equal(items[0].props.children.type, 'p');
    assert.equal(items[1].props.children.type, 'p');
  } finally { React.useSyncExternalStore = original; }
});

function find(tree, predicate) {
  if (!React.isValidElement(tree)) return;
  if (predicate(tree)) return tree;
  for (const child of React.Children.toArray([tree.props.children,tree.props.overview,tree.props.aside,tree.props.similarity,tree.props.grammar])) {
    const match = find(child, predicate);
    if (match) return match;
  }
}

test('adviser approval updates status and stays completed after dismissing the exact success message', async () => {
  const Module = require('node:module');
  const originalLoad = Module._load;
  Module._load = function(request, ...args) {
    if (request === 'react-router') return { ...originalLoad.call(this, request, ...args), useParams: () => ({ id: '101' }) };
    return originalLoad.call(this, request, ...args);
  };
  let Page;
  try { Page = require('../src/pages/adviser/Review_Manuscript.tsx').default; }
  finally { Module._load = originalLoad; }
  const auth = require('../src/hooks/useAuth.ts');
  const api = require('../src/services/adviserReviewService.ts');
  const originals = { state: React.useState, effect: React.useEffect, auth: auth.useAuth, approve: api.approveManuscript };
  const slots = [{ id:101, title:'Review target', status:'under_adviser_review', current_version:1, members:[], similarityReports:[], reviews:[], versions:[] }, '', false];
  let index = 0, approvals = 0;
  React.useState = initial => {
    const slot = index++;
    if (!(slot in slots)) slots[slot] = initial;
    return [slots[slot], update => { slots[slot] = typeof update === 'function' ? update(slots[slot]) : update; }];
  };
  React.useEffect = () => {};
  auth.useAuth = () => ({ token:'review-token' });
  api.approveManuscript = async () => { approvals++; return 'Server message'; };
  const render = () => { index = 0; return Page(); };
  try {
    find(render(), element => element.props.children === 'Approve').props.onClick();
    find(render(), element => element.type === 'form').props.onSubmit({ preventDefault() {} });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(approvals, 1);
    assert.equal(slots[0].status, 'under_department_head_review');
    const tree = render();
    const toast = find(tree, element => element.type === NotificationMessage && element.props.kind === 'success');
    assert.equal(toast.props.message, 'Manuscript approved and forwarded to the department head.');
    assert.equal(find(tree, element => element.props.children === 'Return to review list'), undefined);
    toast.props.onDismiss();
    assert.equal(find(render(), element => element.props.children === 'Approve'), undefined);
    assert(find(render(), element => element.props.to === '/adviser/reviews'));
  } finally {
    React.useState = originals.state; React.useEffect = originals.effect;
    auth.useAuth = originals.auth; api.approveManuscript = originals.approve;
  }
});
