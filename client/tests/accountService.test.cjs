const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function service(fetch) {
  const exports = {};
  let expired = 0;
  const source = ts.transpileModule(fs.readFileSync(require.resolve('../src/services/accountService.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('require', 'exports', 'fetch', source)(name => {
    if (name === '../config/api') return { API_ORIGIN: 'https://test.example' };
    if (name === '../contexts/sessionEvents') return { notifyAuthSessionExpired: () => expired++ };
    throw new Error(name);
  }, exports, fetch);
  return { ...exports, expired: () => expired };
}

test('account and password updates send authenticated PATCH requests with the expected fields', async () => {
  const calls = [];
  const user = { id: 7, first_name: 'New', last_name: 'Name', student_number: '2026-001' };
  const api = service(async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200, json: async () => ({ success: true, data: user }) };
  });
  const input = { first_name: 'New', last_name: 'Name', student_number: '2026-001' };
  assert.deepEqual(await api.updateAccountInfo('session', input), user);
  await api.changePassword('session', 'NewPassword123');
  assert.equal(calls[0].url, 'https://test.example/api/auth/me');
  assert.deepEqual(JSON.parse(calls[0].options.body), input);
  assert.equal(calls[1].url, 'https://test.example/api/auth/me/password');
  assert.deepEqual(JSON.parse(calls[1].options.body), { password: 'NewPassword123' });
  for (const { options } of calls) {
    assert.equal(options.method, 'PATCH');
    assert.equal(options.headers.Authorization, 'Bearer session');
  }
});

test('account updates expose server errors, expire rejected sessions, and handle network and parse failures', async () => {
  const rejected = service(async () => ({ status: 401, ok: false, json: async () => ({ success: false, message: 'Session expired' }) }));
  await assert.rejects(rejected.changePassword('expired', 'NewPassword123'), /Session expired/);
  assert.equal(rejected.expired(), 1);
  const invalid = service(async () => ({ status: 400, ok: false, json: async () => ({ success: false, message: 'Invalid Student ID' }) }));
  await assert.rejects(invalid.updateAccountInfo('session', {}), /Invalid Student ID/);
  const offline = service(async () => { throw new Error('offline'); });
  await assert.rejects(offline.changePassword('session', 'password'), /Could not connect/);
  const unreadable = service(async () => ({ status: 502, ok: false, json: async () => { throw new Error('html'); } }));
  await assert.rejects(unreadable.changePassword('session', 'password'), /unreadable response/);
});
