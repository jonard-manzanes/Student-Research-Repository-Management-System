const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const { getPrivatePdf, retainPdfUrl, clearPrivatePdfCache } = require('../src/services/privatePdfCache.ts');
const original = { fetch: global.fetch, now: Date.now, window: global.window };
afterEach(() => { clearPrivatePdfCache(); global.fetch = original.fetch; Date.now = original.now; global.window = original.window; });
const pdf = etag => new Response('%PDF-private', { headers: { 'Content-Type': 'application/pdf', ETag: etag } });
test('returning to a version revalidates authorization and reuses the same Blob and URL', async () => {
  let requests = 0, bodies = 0;
  global.fetch = async (_url, options) => {
    requests++;
    assert.equal(options.headers.Authorization, 'Bearer session-a'); assert.equal(options.cache, 'no-store');
    if (requests === 1) { bodies++; return pdf('W/"v1"'); }
    assert.equal(options.headers['If-None-Match'], 'W/"v1"');
    return new Response(null, { status: 304 });
  };
  const first = await getPrivatePdf('/private/1', 'session-a', undefined, 1);
  const preview = retainPdfUrl(first), url = preview.url; preview.release();
  const second = await getPrivatePdf('/private/1', 'session-a', undefined, 1);
  const reopened = retainPdfUrl(second);
  assert.strictEqual(second, first); assert.equal(reopened.url, url); reopened.release();
  assert.equal(requests, 2); assert.equal(bodies, 1);
});
test('version, checksum/ETag and session changes cannot reuse old bytes', async () => {
  const headers = []; let etag = '"v1"';
  global.fetch = async (_url, options) => { headers.push(options.headers); return pdf(etag); };
  const first = await getPrivatePdf('/private/1', 'session-a', undefined, 1);
  etag = '"v2"';
  const revised = await getPrivatePdf('/private/1', 'session-a', undefined, 2);
  assert.notStrictEqual(first, revised); assert.equal(headers[1]['If-None-Match'], undefined);
  etag = '"changed-v2"';
  const changed = await getPrivatePdf('/private/1', 'session-a', undefined, 2);
  assert.notStrictEqual(revised, changed); assert.equal(headers[2]['If-None-Match'], '"v2"');
  await getPrivatePdf('/private/1', 'session-b', undefined, 2);
  assert.equal(headers[3]['If-None-Match'], undefined);
});
test('simultaneous consumers share a request; aborting one does not cancel the other', async () => {
  let resolve, signal, calls = 0;
  global.fetch = (_url, options) => { calls++; signal = options.signal; return new Promise(done => { resolve = done; }); };
  const controller = new AbortController();
  const one = getPrivatePdf('/private/1', 'session-a', controller.signal, 1);
  const rejected = assert.rejects(one, { name: 'AbortError' });
  const two = getPrivatePdf('/private/1', 'session-a', undefined, 1);
  controller.abort(); await rejected;
  assert.equal(signal.aborted, false); assert.equal(calls, 1);
  resolve(pdf('"v1"')); assert.equal((await two).type, 'application/pdf');
});
test('a version changing between metadata and PDF retrieval cannot poison the earlier version cache', async () => {
  global.fetch = async () => new Response('%PDF-newer', { headers: {
    'Content-Type': 'application/pdf', ETag: '"v2"', 'X-Manuscript-Version': '2', 'X-Manuscript-Version-Id': '102',
  } });
  await assert.rejects(getPrivatePdf('/private/1', 'session-a', undefined, 1), /version changed/);
  assert.equal((await getPrivatePdf('/private/1', 'session-a', undefined, 102, 'id')).type, 'application/pdf');
});
test('expiry and logout clear validators, and denied authorization never returns a cached Blob', async () => {
  const headers = []; let denied = false;
  global.fetch = async (_url, options) => { headers.push(options.headers); return denied ? new Response('{}', { status: 403 }) : pdf('"v1"'); };
  await getPrivatePdf('/private/1', 'session-a', undefined, 1);
  const now = Date.now(); Date.now = () => now + 11 * 60_000;
  await getPrivatePdf('/private/1', 'session-a', undefined, 1);
  assert.equal(headers[1]['If-None-Match'], undefined);
  denied = true; await assert.rejects(getPrivatePdf('/private/1', 'session-a', undefined, 1), /Unable to load/);
  denied = false; await getPrivatePdf('/private/1', 'session-a', undefined, 1);
  assert.equal(headers[3]['If-None-Match'], undefined);
  clearPrivatePdfCache(); await getPrivatePdf('/private/1', 'session-a', undefined, 1);
  assert.equal(headers[4]['If-None-Match'], undefined);
});
test('cached bytes stay bounded while an active viewer keeps its leased URL valid', async () => {
  const blobs = [];
  global.fetch = async () => {
    const blob = new Blob(['%PDF-test'], { type: 'application/pdf' });
    Object.defineProperty(blob, 'size', { value: 40 * 1024 * 1024 }); blobs.push(blob);
    return { ok: true, status: 200, headers: new Headers({ ETag: '"v1"' }), blob: async () => blob };
  };
  const first = await getPrivatePdf('/private/1', 'session-a', undefined, 1);
  const lease = retainPdfUrl(first);
  await getPrivatePdf('/private/2', 'session-a', undefined, 1);
  await getPrivatePdf('/private/3', 'session-a', undefined, 1);
  const held = retainPdfUrl(first); assert.equal(held.url, lease.url); held.release(); lease.release();
  let conditional;
  global.fetch = async (_url, options) => { conditional = options.headers['If-None-Match']; return pdf('"v1"'); };
  await getPrivatePdf('/private/1', 'session-a', undefined, 1);
  assert.equal(conditional, undefined, 'the oldest 40 MB entry was evicted to respect 100 MB');
});
