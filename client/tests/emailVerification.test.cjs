const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
const auth = require('../src/services/authService.ts');

async function withFetch(handler, run) {
  const original = global.fetch; const requests = [];
  global.fetch = async (url, init) => { requests.push({ url, body: JSON.parse(init.body) }); return handler(url); };
  try { await run(requests); } finally { global.fetch = original; }
}
const reply = (status, body) => ({ ok: status < 400, json: async () => body });

test('sign-in code requests and verification use the existing backend contract', async () => {
  await withFetch(() => reply(200, { success: true, data: { challenge_token: 'challenge', expires_in_minutes: 10 } }), async requests => {
    const result = await auth.requestLoginCode({ email: 'student@evsu.edu.ph', password: 'password123' });
    assert.equal(result.data.challenge_token, 'challenge');
    await auth.verifyLoginCode('challenge', '123456');
    assert.match(requests[0].url, /\/api\/auth\/login\/code$/);
    assert.deepEqual(requests[0].body, { email: 'student@evsu.edu.ph', password: 'password123' });
    assert.match(requests[1].url, /\/api\/auth\/login\/verify-code$/);
    assert.deepEqual(requests[1].body, { challenge_token: 'challenge', code: '123456' });
  });
});

test('verifyEmail and resendVerification post to the auth endpoints', async () => {
  await withFetch(() => reply(200, { success: true, message: 'ok' }), async requests => {
    await auth.verifyEmail('a'.repeat(64));
    await auth.resendVerification(' student@evsu.edu.ph ');
    assert.match(requests[0].url, /\/api\/auth\/verify-email$/);
    assert.deepEqual(requests[0].body, { token: 'a'.repeat(64) });
    assert.match(requests[1].url, /\/api\/auth\/resend-verification$/);
    assert.deepEqual(requests[1].body, { email: 'student@evsu.edu.ph' });
  });
});

test('login failures keep the backend error code for unverified accounts', async () => {
  await withFetch(() => reply(403, { success: false, code: 'EMAIL_NOT_VERIFIED', message: 'Verify your email before signing in.' }), async () => {
    await assert.rejects(auth.login({ email: 'student@evsu.edu.ph', password: 'password123' }),
      error => error instanceof auth.AuthRequestError && error.code === 'EMAIL_NOT_VERIFIED' && error.message === 'Verify your email before signing in.');
  });
});
