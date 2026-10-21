const { test, before, after } = require('node:test');
require('./helpers/approvedAdviserSession')(test);
const assert = require('node:assert/strict');
const { preferenceFor, applyPreferences } = require('../src/services/grammarIgnoreService');
const db = require('../src/db/database');
const access = require('../src/models/grammarModel');
const reports = require('../src/services/grammarService');
const preferences = require('../src/models/grammarIgnoreModel');
const finding = (id, original = 'recieve', category = 'Spelling', ruleId = 'MORFOLOGIK_RULE_EN_US') => ({ id, original, category, ruleId, page: Number(id) || 1, pages: [1], explanation: 'Possible spelling mistake.', replacements: ['receive'], correction: 'receive' });
const report = { status: 'completed', manuscriptId: 7, versionId: 11, version: 1, contentHash: 'a'.repeat(64),
  findings: [finding('1'), finding('2'), finding('3'), finding('4', 'recieve', 'Grammar', 'OTHER_RULE'), finding('5', 'Recieve')], counts: { total: 5, spelling: 4, grammar: 1, punctuation: 0, style: 0 } };
const preference = (scope, id = '1') => preferenceFor(report, id, scope, report.versionId, report.contentHash);
test('repeated misspellings are grouped and remain visible until explicitly ignored', () => {
  const result = applyPreferences(report, []);
  assert.equal(result.findings.length, 5); assert.equal(result.termGroups.length, 1);
  assert.equal(result.termGroups[0].term, 'recieve'); assert.equal(result.termGroups[0].count, 3);
  assert.equal(result.termGroups[0].visibleCount, 3); assert.equal(result.ignoredFindings.length, 0);
});
test('ignore all matches only the exact-case normalized term and relevant spelling rule', () => {
  const pref = preference('term'), result = applyPreferences(report, [pref]);
  assert.deepEqual(result.findings.map(f => f.id), ['4', '5']); assert.equal(result.ignoredFindings.length, 3);
  assert.deepEqual(result.counts, { total: 2, spelling: 1, grammar: 1, punctuation: 0, style: 0 });
  assert.equal(result.termGroups[0].ignoredCount, 3); assert.equal(report.findings.length, 5);
  assert.equal(applyPreferences({ ...report, versionId: 12, contentHash: 'b'.repeat(64) }, [pref]).ignoredFindings.length, 3);
  assert.throws(() => preference('term', '4'), { statusCode: 400 });
});
test('technical names retain case distinctions while equivalent Unicode text normalizes', () => {
  const r = { ...report, findings: [finding('1', 'MediRemind'), finding('2', 'MEDIREMIND'), finding('3', 'MediRemind'), finding('4', 'Cafe\u0301'), finding('5', 'Café')] };
  const result = applyPreferences(r, []); assert.equal(result.termGroups.length, 2);
  const pref = preferenceFor(r, '1', 'term', r.versionId, r.contentHash);
  assert.deepEqual(applyPreferences(r, [pref]).ignoredFindings.map(f => f.id), ['1', '3']);
});
test('occurrence ignores survive reruns but never move to another version or PDF hash', () => {
  const pref = preference('occurrence');
  assert.equal(applyPreferences(report, [pref]).ignoredFindings.length, 1);
  assert.equal(applyPreferences(structuredClone(report), [pref]).ignoredFindings.length, 1);
  assert.equal(applyPreferences({ ...report, versionId: 12 }, [pref]).ignoredFindings.length, 0);
  assert.equal(applyPreferences({ ...report, contentHash: 'b'.repeat(64) }, [pref]).ignoredFindings.length, 0);
  assert.equal(applyPreferences(report, []).findings.length, 5);
  assert.throws(() => preferenceFor(report, '1', 'term', 99, report.contentHash), { statusCode: 409 });
});
let server, base; const stored = new Map();
const originals = { access: access.currentVersion, status: reports.status, list: preferences.list, save: preferences.save, remove: preferences.remove, execute: db.execute };
before(async () => {
  process.env.JWT_SECRET = 'grammar-ignores-test';
  access.currentVersion = async user => user.id === 99 ? null : { manuscriptId: 7, versionId: 11 };
  reports.status = () => structuredClone(report);
  preferences.list = async id => [...stored.values()].filter(p => p.manuscriptId === id);
  preferences.save = async (id, actor, pref) => stored.set(pref.id, { ...pref, manuscriptId: id, createdBy: actor });
  preferences.remove = async (id, prefId) => { if (stored.get(prefId)?.manuscriptId === id) stored.delete(prefId); };
  const app = require('express')(); app.use(require('express').json()); app.use('/api/grammar', require('../src/routes/grammarRoutes'));
  app.use((err, req, res, next) => res.status(err.statusCode || 500).json({ success: false, message: err.message }));
  server = app.listen(0); await new Promise(resolve => server.once('listening', resolve)); base = `http://127.0.0.1:${server.address().port}/api/grammar/manuscripts/7`;
});
after(async () => {
  access.currentVersion = originals.access; reports.status = originals.status;
  preferences.list = originals.list; preferences.save = originals.save; preferences.remove = originals.remove; db.execute = originals.execute;
  await new Promise(resolve => server.close(resolve)); await db.end();
});
async function request(path = '', method = 'GET', body, { id = 1, role = 'student', token = true } = {}) {
  return fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + require('jsonwebtoken').sign({ id, role, email: 'test@example.invalid' }, process.env.JWT_SECRET) } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
const input = { findingId: '1', scope: 'term', versionId: 11, contentHash: report.contentHash };
test('authorized students and reviewers can ignore and restore with recalculated cached results', async () => {
  stored.clear();
  const ignored = await request('/ignores', 'POST', input); assert.equal(ignored.status, 200);
  const data = (await ignored.json()).data; assert.equal(data.counts.total, 2); assert.equal(data.ignoredFindings.length, 3);
  assert.equal((await (await request()).json()).data.counts.total, 2);
  const restore = await request('/ignores/' + data.ignorePreferences[0].id, 'DELETE', undefined, { role: 'adviser' });
  assert.equal(restore.status, 200); assert.equal((await restore.json()).data.counts.total, 5);
});
test('ignore endpoints reject unauthorized actors, stale reports, forged terms and unrelated grammar scopes', async () => {
  assert.equal((await request('/ignores', 'POST', input, { token: false })).status, 401);
  assert.equal((await request('/ignores', 'POST', input, { role: 'administrator' })).status, 403);
  assert.equal((await request('/ignores', 'POST', input, { id: 99 })).status, 404);
  assert.equal((await request('/ignores', 'POST', { ...input, versionId: 12 })).status, 409);
  assert.equal((await request('/ignores', 'POST', { ...input, findingId: '4' })).status, 400);
  assert.equal((await request('/ignores', 'POST', { ...input, findingId: 'unknown' })).status, 404);
  assert.equal((await request('/ignores/x', 'DELETE')).status, 400);
});
test('persistent preference writes and restores are manuscript-scoped, idempotent and actor-attributed', async () => {
  let calls = [];
  const previous = db.execute;
  db.execute = async (sql, params) => { calls.push({ sql, params }); return [[]]; };
  try {
    const pref = preference('occurrence');
    await originals.save(7, 8, pref); assert.match(calls[0].sql, /ON DUPLICATE KEY/); assert.equal(calls[0].params.at(-1), 8);
    await originals.remove(7, pref.id); assert.match(calls[1].sql, /manuscript_id=\? AND id=\?/); assert.deepEqual(calls[1].params, [7, pref.id]);
  } finally { db.execute = previous; }
});
test('additive migration preserves existing data and supplies manuscript/version foreign keys', async () => {
  let sql; await require('../scripts/migrateGrammarIgnores')({ query: async text => { sql = text; } });
  assert.match(sql, /CREATE TABLE IF NOT EXISTS/); assert.match(sql, /utf8mb4_bin/);
  assert.match(sql, /REFERENCES manuscripts\(id\)/); assert.match(sql, /REFERENCES manuscript_versions\(id\)/);
  assert.doesNotMatch(sql, /DROP|TRUNCATE/);
});
