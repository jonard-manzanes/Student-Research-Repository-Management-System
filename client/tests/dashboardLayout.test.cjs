const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
require.extensions['.css'] = () => {};
require.extensions['.png'] = module => { module.exports = 'logo.png'; };
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const router = require('react-router');
const { AuthContext } = require('../src/contexts/AuthContextStore.ts');
const Module = require('node:module');
const originalLoad = Module._load;
let hookPath = null;
Module._load = function(request, ...args) {
  if (request === 'react-router') return { ...router, useLocation: () => hookPath ? { pathname: hookPath } : router.useLocation() };
  return originalLoad.call(this, request, ...args);
};
const Layout = require('../src/layouts/DashboardLayout.tsx').default;
Module._load = originalLoad;
const RoleSidebar = require('../src/components/navigation/RoleSidebar.tsx').default;
const Shell = require('../src/components/Sidebar/SidebarShell.tsx').default;
const { navigationConfig } = require('../src/config/navigation.ts');
const auth = { user: { first_name: 'Test', last_name: 'User', email: 'test@example.invalid' }, token: null, signOut() {} };
function renderRole(role, path, user = auth.user) {
  return renderToStaticMarkup(React.createElement(router.MemoryRouter, { initialEntries: [path] },
    React.createElement(AuthContext.Provider, { value: { ...auth, user } }, React.createElement(Layout, {
      roleLabel: navigationConfig[role].title, sidebar: React.createElement(RoleSidebar, { role }),
    }))));
}
function find(tree, predicate) {
  if (!React.isValidElement(tree)) return;
  if (predicate(tree)) return tree;
  for (const child of React.Children.toArray(tree.props.children)) { const found = find(child, predicate); if (found) return found; }
}
function withHooks(run) {
  const state = [];
  let index = 0;
  const previous = { state: React.useState, ref: React.useRef, context: React.useContext, effect: React.useEffect };
  React.useState = initial => {
    const slot = index++;
    if (!(slot in state)) state[slot] = typeof initial === 'function' ? initial() : initial;
    return [state[slot], value => { state[slot] = typeof value === 'function' ? value(state[slot]) : value; }];
  };
  React.useRef = initial => ({ current: initial });
  React.useContext = () => auth;
  React.useEffect = () => {};
  hookPath = '/student';
  try { run(component => { index = 0; return component(); }); }
  finally { Object.assign(React, { useState: previous.state, useRef: previous.ref, useContext: previous.context, useEffect: previous.effect }); hookPath = null; }
}

test('each role retains all configured destinations, active links, identity and its own profile destination', () => {
  for (const [role, config] of Object.entries(navigationConfig)) {
    const html = renderRole(role, config.items[0].to);
    for (const item of config.items) assert(html.includes(`href="${item.to}"`), `${role}: ${item.to}`);
    assert(html.includes(`aria-label="${config.title} navigation"`));
    assert(html.includes(`href="${config.items[0].to}/profile"`));
    assert(html.includes('aria-current="page"'));
    assert(html.includes('Test User'));
    assert.equal((html.match(/>Sign out</g) || []).length, 1);
    assert(html.indexOf('</nav>') < html.indexOf('class="sidebar-footer"'));
  }
});
test('nested routes keep their parent active and identify the current detail context', () => {
  for (const [role, path, label] of [['student', '/student/manuscripts/42', 'My Manuscripts'], ['adviser', '/adviser/reviews/42', 'Manuscript Reviews'], ['department_head', '/head/repository/42', 'Research Repository']]) {
    const html = renderRole(role, path);
    const header = html.match(/<header class="workspace-header">([\s\S]*?)<\/header>/)[1];
    const title = path.includes('/repository/') ? 'Research Details' : 'Manuscript Details';
    assert(header.includes(`>${label}</a>`));
    assert(header.includes(`title="${title}">${title}</span>`));
    assert(header.includes(`href="${path.slice(0, path.lastIndexOf('/'))}"`));
    assert(!header.includes('<h1'));
    assert.match(html, new RegExp(`aria-current="page"[^>]*href="${path.slice(0, path.lastIndexOf('/'))}"`));
  }
});
test('tablet menu opens, Escape closes it and returns focus to its toggle', () => {
  withHooks(render => {
    const draw = () => render(() => Shell({ title: 'Student', children: 'Navigation' }));
    let tree = draw();
    const toggle = find(tree, node => node.props.className === 'sidebar-menu-toggle');
    toggle.props.onClick();
    tree = draw();
    assert(tree.props.className.includes('menu-open'));
    let focused = false;
    find(tree, node => node.props.className === 'sidebar-menu-toggle').props.ref.current = { focus() { focused = true; } };
    tree.props.onKeyDown({ key: 'Escape' });
    assert(focused);
    assert(!draw().props.className.includes('menu-open'));
  });
});

test('header identifies advisee details, account pages and standalone role pages', () => {
  for (const [role, path, title] of [
    ['adviser', '/adviser/advisees/12', 'Advisee Details'],
    ['administrator', '/admin/profile', 'My Profile'],
    ['department_head', '/head/approvals', 'Pending final approvals'],
    ['student', '/student/revisions', 'Revision Requests'],
  ]) {
    const header = renderRole(role, path).match(/<header class="workspace-header">([\s\S]*?)<\/header>/)[1];
    assert(header.includes('title="' + title + '">' + title + '</span>'));
    assert(!header.includes('Show navigation'));
    assert(!header.includes('Hide navigation'));
  }
});
test('profile preserves full long identity in titles and links to the current role account', () => {
  const user = { first_name: 'A very long given name', last_name: 'And a very long family name', email: 'a.long.email.address@example.invalid' };
  const header = renderRole('administrator', '/admin/users', user).match(/<header class="workspace-header">([\s\S]*?)<\/header>/)[1];
  assert(header.includes('title="' + user.first_name + ' ' + user.last_name + '"'));
  assert(header.includes('title="' + user.email + '"'));
  assert(header.includes('href="/admin/profile"'));
});

test('mobile table labels retain column meaning, caption, row content and existing action destinations', () => {
  const { DataTable } = require('../src/components/ui.tsx');
  const props = { caption: 'Review queue', rows: [{ id: 7, title: 'Research manuscript' }], columns: [
    { key: 'title', header: 'Research title', render: row => row.title },
    { key: 'action', header: 'Action', render: row => React.createElement('a', { href: '/adviser/reviews/' + row.id }, 'Review') },
  ] };
  const html = renderToStaticMarkup(React.createElement(DataTable, { ...props, mobileLabels: true }));
  assert(html.includes('<caption class="sr-only">Review queue</caption>'));
  assert(html.includes('data-label="Research title">Research manuscript'));
  assert(html.includes('data-label="Action"'));
  assert(html.includes('href="/adviser/reviews/7"'));
  const unchanged = renderToStaticMarkup(React.createElement(DataTable, props));
  assert(!unchanged.includes('data-label='));
});
