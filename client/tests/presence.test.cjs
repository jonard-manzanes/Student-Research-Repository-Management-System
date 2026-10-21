const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
const React = require('react');
const presence = require('../src/services/presenceService.ts');
const authConfig = require('../src/config/auth.ts');
const { AuthProvider } = require('../src/contexts/AuthContext.tsx');
const user = { id: 1, first_name: 'Test', last_name: 'Student', email: 'student@evsu.edu.ph', role: 'student', is_active: true };
const token = label => label + '.' + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.signature';

function browser(run) {
  const originalAutoLogout = authConfig.AUTO_LOGOUT_ENABLED;
  authConfig.AUTO_LOGOUT_ENABLED = true;
  const originals = { window: global.window, document: global.document, fetch: global.fetch,
    state: React.useState, effect: React.useEffect, memo: React.useMemo, callback: React.useCallback };
  const storage = new Map(), events = new Map(), documentEvents = new Map(), intervals = new Map(), timeouts = new Map();
  const requests = [], effects = [];
  let state, sequence = 0;
  global.window = {
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    atob: value => Buffer.from(value, 'base64').toString(),
    addEventListener: (key, fn) => events.set(key, fn), removeEventListener: key => events.delete(key),
    dispatchEvent: event => events.get(event.type)?.(event),
    setInterval: (fn, ms) => { const id = ++sequence; intervals.set(id, { fn, ms }); return id; }, clearInterval: id => intervals.delete(id),
    setTimeout: (fn, ms) => { const id = ++sequence; timeouts.set(id, { fn, ms }); return id; }, clearTimeout: id => timeouts.delete(id),
  };
  global.document = { visibilityState: 'visible', addEventListener: (key, fn) => { if (!documentEvents.has(key)) documentEvents.set(key, new Set()); documentEvents.get(key).add(fn); }, removeEventListener: (key, fn) => documentEvents.get(key)?.delete(fn) };
  global.fetch = async (url, options) => { requests.push({ url, options }); return { status: 200 }; };
  React.useState = initial => { if (state === undefined) state = typeof initial === 'function' ? initial() : initial; return [state, next => { state = next; }]; };
  React.useEffect = setup => effects.push(setup);
  React.useMemo = fn => fn(); React.useCallback = fn => fn;
  const render = () => { effects.length = 0; return AuthProvider({ children: null }).props.value; };
  const cleanup = () => {
    authConfig.AUTO_LOGOUT_ENABLED = originalAutoLogout;
    global.window = originals.window; global.document = originals.document; global.fetch = originals.fetch;
    React.useState = originals.state; React.useEffect = originals.effect; React.useMemo = originals.memo; React.useCallback = originals.callback;
  };
  try {
    const result = run({ render, storage, events, documentEvents, intervals, timeouts, requests, effects, state: () => state });
    if (result?.then) return result.finally(cleanup);
    cleanup(); return result;
  } catch (error) { cleanup(); throw error; }
}

test('web login/restoration starts the token heartbeat; closing a tab stops it without logging out other tabs', () => browser(h => {
  const jwt = token('web'); h.storage.set('authToken', jwt); h.storage.set('authUser', JSON.stringify(user));
  const auth = h.render(); assert.equal(auth.token, jwt);
  const cleanups = h.effects.map(setup => setup()).filter(Boolean);
  assert.equal(h.requests[0].options.headers.Authorization, 'Bearer ' + jwt);
  assert(h.requests[0].url.endsWith('/presence/heartbeat'));
  const interval = [...h.intervals.values()][0]; assert.equal(interval.ms, 60000);
  interval.fn(); h.documentEvents.get('visibilitychange').forEach(fn => fn());
  assert.equal(h.requests.length, 3);
  cleanups.forEach(cleanup => cleanup());
  assert.equal(h.intervals.size, 0);
  assert(!h.requests.some(request => request.url.endsWith('/offline')));
}));

test('web logout sends its own token and preserves a newer login saved by another tab', () => browser(h => {
  const own = token('own'), newer = token('newer');
  h.storage.set('authToken', own); h.storage.set('authUser', JSON.stringify(user));
  const auth = h.render();
  h.storage.set('authToken', newer);
  auth.signOut();
  assert.equal(h.requests.at(-1).options.headers.Authorization, 'Bearer ' + own);
  assert(h.requests.at(-1).url.endsWith('/presence/offline'));
  assert.equal(h.storage.get('authToken'), newer);
  assert.equal(h.state(), null);
}));

test('web tabs synchronize explicit logout; token expiry also calls the session logout path', () => browser(h => {
  h.storage.set('authToken', token('web')); h.storage.set('authUser', JSON.stringify(user));
  h.render(); const cleanups = h.effects.map(setup => setup()).filter(Boolean);
  h.storage.delete('authToken'); h.storage.delete('authUser');
  h.events.get('storage')({ key: 'authToken' });
  assert.equal(h.state(), null);
  cleanups.forEach(cleanup => cleanup());
  const expired = 'web.' + Buffer.from(JSON.stringify({ exp: 1 })).toString('base64url') + '.signature';
  h.storage.set('authToken', expired); h.storage.set('authUser', JSON.stringify(user));
  h.events.clear(); h.timeouts.clear();
  // Re-enter the provider with the expired session using its public sign-in API.
  h.render().signIn(expired, user); h.render();
  const nextCleanups = h.effects.map(setup => setup()).filter(Boolean);
  [...h.timeouts.values()][0].fn();
  assert.equal(h.state(), null); assert(!h.storage.has('authToken'));
  nextCleanups.forEach(cleanup => cleanup());
}));

test('disabled auto logout keeps persistent sessions while server rejection still signs out', () => browser(h => {
  authConfig.AUTO_LOGOUT_ENABLED = false;
  const persistent = 'web.' + Buffer.from(JSON.stringify({ auto_logout: false })).toString('base64url') + '.signature';
  h.storage.set('authToken', persistent); h.storage.set('authUser', JSON.stringify(user));
  h.render();
  const cleanups = h.effects.map(setup => setup()).filter(Boolean);
  assert.equal(h.timeouts.size, 0);
  assert.equal(h.state().token, persistent);
  h.events.get('auth:session-expired')();
  assert.equal(h.state(), null);
  assert(!h.storage.has('authToken'));
  cleanups.forEach(cleanup => cleanup());
}));

test('presence uses authenticated keepalive requests; outages are silent and rejected heartbeats expire the local session', async () => browser(async h => {
  await presence.markPresenceOffline('web-token');
  assert.equal(h.requests[0].options.keepalive, true);
  global.fetch = async () => { throw new Error('offline'); };
  await presence.sendPresenceHeartbeat('web-token');
  h.storage.set('authToken', 'web-token');
  let expired = 0; h.events.set('auth:session-expired', () => expired++);
  global.fetch = async () => ({ status: 401 });
  await presence.sendPresenceHeartbeat('web-token'); assert.equal(expired, 1);
  await presence.markPresenceOffline('web-token'); assert.equal(expired, 1, 'offline errors must not trigger a logout loop');
  h.storage.set('authToken', 'new-token');
  await presence.sendPresenceHeartbeat('web-token'); assert.equal(expired, 1, 'a stale heartbeat must not expire a newer login');
}));
