const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
// Compile the actual client service and its local helpers in this test process.
require.extensions['.ts'] = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  module._compile(compiled, filename);
};
const api = require('../src/services/manuscriptService.ts');
const originalFetch = global.fetch;
const originalWindow = global.window;
const originalXhr = global.XMLHttpRequest;
afterEach(() => {
  global.fetch = originalFetch;
  global.window = originalWindow;
  global.XMLHttpRequest = originalXhr;
});
test('dashboard, list, and details call real student endpoints with bearer auth and encoded filters', async () => {
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url: new URL(url), options });
    return new Response(JSON.stringify({ success: true, data: { received: true } }));
  };
  const controller = new AbortController();
  await api.getStudentDashboard('student-token', controller.signal);
  await api.getStudentManuscripts('student-token', { search: 'AI & climate', status: 'revision', sort: 'title', page: 2, pageSize: 10 });
  await api.getStudentManuscript('student-token', '101');
  assert.equal(calls[0].url.pathname, '/api/manuscripts/dashboard');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer student-token');
  assert.equal(calls[0].options.signal, controller.signal);
  assert.equal(calls[1].url.searchParams.get('search'), 'AI & climate');
  assert.equal(calls[1].url.searchParams.get('status'), 'revision');
  assert.equal(calls[1].url.searchParams.get('page'), '2');
  assert.equal(calls[2].url.pathname, '/api/manuscripts/101');
});
test('missing sessions, network failures, invalid responses, and API failures produce errors', async () => {
  await assert.rejects(api.getStudentDashboard(null), /session/);
  global.fetch = async () => { throw new Error('offline'); };
  await assert.rejects(api.getStudentDashboard('token'), /connect/);
  global.fetch = async () => new Response('invalid JSON');
  await assert.rejects(api.getStudentDashboard('token'), /unreadable/);
  global.fetch = async () => new Response(JSON.stringify({ success: false, message: 'Access denied' }), { status: 403 });
  await assert.rejects(api.getStudentDashboard('token'), /Access denied/);
});
test('401 expires the existing auth session and aborted reads do not turn into connection errors', async () => {
  const events = [];
  global.window = { dispatchEvent: event => events.push(event.type) };
  global.fetch = async () => new Response(JSON.stringify({ success: false, message: 'Expired' }), { status: 401 });
  await assert.rejects(api.getStudentDashboard('token'), /Expired/);
  assert.deepEqual(events, ['auth:session-expired']);
  const controller = new AbortController();
  controller.abort();
  const aborted = new DOMException('Aborted', 'AbortError');
  global.fetch = async () => { throw aborted; };
  await assert.rejects(api.getStudentDashboard('token', controller.signal), error => error === aborted);
});
test('successful draft saves and submissions invalidate mounted student resources', async () => {
  const events = [];
  const requests = [];
  global.window = { dispatchEvent: event => events.push(event.type) };
  global.XMLHttpRequest = class {
    upload = {};
    status = 201;
    responseText = JSON.stringify({ success: true, message: 'Saved', data: { manuscriptId: 101 } });
    open(method, url) { requests.push({ method, url }); }
    setRequestHeader() {}
    send(body) { assert.equal(body.get('manuscriptId'), '101'); this.onload(); }
  };
  const input = { title: 'Existing draft', manuscriptId: 101, authorIds: [1] };
  await api.saveManuscriptDraft(input, 'token');
  await api.submitManuscript(input, 'token');
  assert.deepEqual(events, [api.MANUSCRIPTS_CHANGED_EVENT, api.MANUSCRIPTS_CHANGED_EVENT]);
  assert.equal(requests[0].url.endsWith('/drafts'), true);
  assert.equal(requests[1].url.endsWith('/manuscripts'), true);
});
test('failed mutations do not invalidate resources, and PDF downloads stay authenticated', async () => {
  const events = [];
  global.window = { dispatchEvent: event => events.push(event.type) };
  global.XMLHttpRequest = class {
    upload = {};
    status = 404;
    responseText = JSON.stringify({ success: false, message: 'Draft unavailable' });
    open() {}
    setRequestHeader() {}
    send() { this.onload(); }
  };
  await assert.rejects(api.saveManuscriptDraft({ title: 'Draft' }, 'token'), /unavailable/);
  assert.equal(events.length, 0);
  global.fetch = async (url, options) => {
    assert.equal(new URL(url).pathname, '/api/manuscripts/101/file');
    assert.equal(options.headers.Authorization, 'Bearer token');
    return new Response('%PDF-test', { headers: { 'Content-Type': 'application/pdf' } });
  };
  assert.equal(await (await api.getStudentManuscriptPdf('token', 101)).text(), '%PDF-test');
});
