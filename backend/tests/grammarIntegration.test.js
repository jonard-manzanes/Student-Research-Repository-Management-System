const { test, before, after } = require('node:test');
require('./helpers/approvedAdviserSession')(test);
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const PDF = require('pdfkit');
const db = require('../src/db/database');
const model = require('../src/models/grammarModel');
const storage = require('../src/services/r2Service');
const lt = require('../src/services/languageToolService');
const service = require('../src/services/grammarService');
const ignores = require('../src/models/grammarIgnoreModel');
const reports = require('../src/models/grammarCacheModel');
const reportOriginal = { read: reports.read, save: reports.save, lock: reports.lock };
const savedReports = new Map(), locks = new Set();
reports.read = async source => structuredClone(savedReports.get(reports.keyFor(source)) || null);
reports.save = async (source, result) => savedReports.set(reports.keyFor(source), structuredClone(result));
reports.lock = async source => { const key = reports.keyFor(source); if (locks.has(key)) return null; locks.add(key); return async () => { locks.delete(key); }; };
after(() => Object.assign(reports, reportOriginal));
const textModel = require('../src/models/manuscriptTextModel');
const originalText = { read: textModel.read, save: textModel.save, lock: textModel.lock };
const extracted = new Map();
textModel.read = async source => extracted.get(textModel.identity(source)) || null;
textModel.save = async (source, contentHash, prepared) => {
  const saved = { cacheKey: textModel.digest([source.versionId, contentHash]), contentHash, prepared };
  extracted.set(textModel.identity(source), saved); return saved;
};
textModel.lock = async () => async () => {};
after(() => Object.assign(textModel, originalText));
const originalList = ignores.list;
after(() => { ignores.list = originalList; });
process.env.PDF_CACHE_DIR = require('node:path').join(require('node:os').tmpdir(), 'grammar-tests-' + require('node:crypto').randomUUID());
after(() => require('node:fs/promises').rm(process.env.PDF_CACHE_DIR, { recursive: true, force: true }));
const original = { source: model.currentVersion, storage: storage.getPdfObject, check: lt.check, execute: db.execute };
let server, base, bytes, version = 1, file = 'private/v1.pdf', downloads = 0;
before(async () => {
  ignores.list = async () => [];
  bytes = await new Promise(resolve => { const d = new PDF(); const chunks = []; d.on('data', c => chunks.push(c)); d.on('end', () => resolve(Buffer.concat(chunks))); d.text('This are a genuine grammar error in a complete research sentence with original academic text.'); d.end(); });
  process.env.JWT_SECRET = 'grammar-test';
  model.currentVersion = async (user, id) => user.id === 99 || id === 404 ? null : ({ manuscriptId: id, versionId: id * 100 + version, version, fileUrl: file });
  storage.getPdfObject = async () => { downloads++; return { Body: Readable.from([bytes]) }; };
  lt.check = async text => ({ version: '6.6', matches: [{ offset: text.indexOf('are'), length: 3, message: 'Use is.', replacements: [{ value: 'is' }], rule: { id: 'AGREEMENT', category: { id: 'GRAMMAR' } } }] });
  const app = require('express')(); app.use('/api/grammar', require('../src/routes/grammarRoutes'));
  app.use((err, req, res, next) => res.status(err.statusCode || 500).json({ success: false, message: err.statusCode ? err.message : 'Internal error' }));
  server = app.listen(0); await new Promise(resolve => server.once('listening', resolve)); base = `http://127.0.0.1:${server.address().port}/api/grammar/manuscripts`;
});
after(async () => { model.currentVersion = original.source; storage.getPdfObject = original.storage; lt.check = original.check; db.execute = original.execute; await new Promise(resolve => server.close(resolve)); await db.end(); });
async function request(id = 1, method = 'GET', { user = 1, role = 'student', token = true } = {}) {
  return fetch(`${base}/${id}`, { method, headers: token ? { Authorization: 'Bearer ' + require('jsonwebtoken').sign({ id: user, role, email: 'test@example.invalid' }, process.env.JWT_SECRET) } : {} });
}
async function complete(id) {
  for (let i = 0; i < 100; i++) { const data = (await (await request(id)).json()).data; if (['completed', 'failed'].includes(data.status)) return data; await new Promise(resolve => setTimeout(resolve, 20)); }
  throw new Error('Job did not finish');
}
test('authenticated version-specific background check is reused across student and adviser access', async () => {
  assert.equal((await (await request()).json()).data.status, 'idle');
  assert.equal((await request(1, 'POST')).status, 202);
  const result = await complete(1);
  assert.equal(result.status, 'completed'); assert.equal(result.versionId, 101);
  assert.equal(result.counts.total, 1); assert.equal(result.findings[0].page, 1); assert.equal(result.languageToolVersion, '6.6');
  assert.match(result.contentHash, /^[a-f0-9]{64}$/); assert.equal(result.source, undefined);
  const before = downloads;
  const repeated = await request(1, 'POST', { role: 'adviser' }); assert.equal(repeated.status, 200);
  assert.equal(downloads, before);
  version = 2; file = 'private/v2.pdf';
  assert.equal((await (await request()).json()).data.status, 'idle');
  assert.equal((await request(1, 'POST')).status, 202);
  assert.equal((await complete(1)).versionId, 102); assert.equal(downloads, before + 1);
});
test('authorization, invalid identifiers and database errors fail before storage access', async () => {
  const before = downloads;
  assert.equal((await request(1, 'POST', { token: false })).status, 401);
  assert.equal((await request(1, 'POST', { role: 'administrator' })).status, 403);
  assert.equal((await request(1, 'POST', { user: 99 })).status, 404);
  assert.equal((await request('invalid')).status, 400);
  const previous = model.currentVersion; model.currentVersion = async () => { throw new Error('DB'); };
  try { assert.equal((await request()).status, 500); } finally { model.currentVersion = previous; }
  assert.equal(downloads, before);
});
test('offline LanguageTool produces a retryable failed report without partial findings', async () => {
  const previous = lt.check;
  lt.check = async () => { throw Object.assign(new Error('LanguageTool is offline.'), { statusCode: 503 }); };
  try {
    await request(3, 'POST'); const result = await complete(3);
    assert.equal(result.status, 'failed'); assert.equal(result.findings.length, 0); assert.match(result.message, /offline/);
  } finally { lt.check = previous; }
  await request(3, 'POST'); assert.equal((await complete(3)).status, 'completed');
});
test('a stalled PDF download times out and aborts storage instead of leaving extraction at zero', async () => {
  const previous = storage.getPdfObject; let signal;
  storage.getPdfObject = async (url, options) => { signal = options.abortSignal; return new Promise(() => {}); };
  try {
    await assert.rejects(service.download({ fileUrl: 'private/stalled.pdf' }, { timeoutMs: 10 }), { statusCode: 503 });
    assert.equal(signal.aborted, true);
  } finally { storage.getPdfObject = previous; }
});
test('model binds access to active owner/member, assigned adviser or assigned head and current version', async () => {
  const previous = db.execute;
  try {
    for (const role of ['student', 'adviser', 'department_head']) {
      db.execute = async (sql, params) => {
        assert.match(sql, /v.version_number=m.current_version/); assert.match(sql, /actor.is_active=1/);
        assert.deepEqual(params, role === 'student' ? [7, 2, 7, 7] : [7, 2, 7]);
        assert(sql.includes(role === 'student' ? 'mm.student_id' : role === 'adviser' ? 'm.adviser_id' : 'm.department_head_id'));
        return [[{ versionId: 88 }]];
      };
      assert.equal((await original.source({ id: 7, role }, 2)).versionId, 88);
    }
  } finally { db.execute = previous; }
});

test('durable reopen skips download and checker; explicit recheck reuses PDF', async () => {
  let checks = 0; const previous = lt.check;
  lt.check = async text => { checks++; return previous(text); };
  try {
    await request(20, 'POST', { user: 22 }); await complete(20);
    const count = downloads, checked = checks;
    const report = await (await request(20)).json();
    assert.equal(report.data.status, 'completed');
    await request(20, 'POST', { user: 22 });
    assert.equal(downloads, count); assert.equal(checks, checked);
    const token = require('jsonwebtoken').sign({ id: 22, role: 'student', email: 'test@example.invalid' }, process.env.JWT_SECRET);
    const response = await fetch(base + '/20?recheck=true', { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
    assert.equal(response.status, 202);
    await complete(20);
    assert.equal(downloads, count); assert.ok(checks > checked);
  } finally { lt.check = previous; }
});

test('simultaneous starts share one analysis and interrupted workers never restart on read', async () => {
  const source = await model.currentVersion({ id: 1, role: 'student' }, 30);
  const before = downloads; let checks = 0; const previous = lt.check;
  lt.check = async text => { checks++; return previous(text); };
  try {
    const results = await Promise.all(Array.from({ length: 8 }, () => service.start(source)));
    assert(results.every(result => ['queued', 'processing'].includes(result.status)));
    assert.equal((await complete(30)).status, 'completed');
    assert.equal(downloads, before + 1); assert.equal(checks, 1);
    const abandoned = { ...source, versionId: source.versionId + 500 };
    await reports.save(abandoned, { status: 'processing', findings: [] });
    assert.equal((await service.status(abandoned)).status, 'failed');
    assert.equal(downloads, before + 1); assert.equal(checks, 1);
  } finally { lt.check = previous; }
});
