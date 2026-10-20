const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db/database');
const reports = require('../src/models/grammarCacheModel');
const original = { execute: db.execute, getConnection: db.getConnection };
after(async () => { Object.assign(db, original); await db.end(); });
test('analysis key isolates version, PDF checksum, object and checker configuration', () => {
  const source = { versionId: 1, fileUrl: 'object/a', documentSha256: 'a'.repeat(64) };
  const key = reports.keyFor(source);
  for (const change of [{ versionId: 2 }, { fileUrl: 'object/b' }, { documentSha256: 'b'.repeat(64) }]) assert.notEqual(reports.keyFor({ ...source, ...change }), key);
  const previous = process.env.GRAMMAR_CHECKER_VERSION;
  try { process.env.GRAMMAR_CHECKER_VERSION = 'next'; assert.notEqual(reports.keyFor(source), key); }
  finally { if (previous === undefined) delete process.env.GRAMMAR_CHECKER_VERSION; else process.env.GRAMMAR_CHECKER_VERSION = previous; }
});
test('SQL persists complete report and reads driver JSON/string representations', async () => {
  const result = { status: 'completed', grammarScore: 98, contentHash: 'a'.repeat(64), findings: [{ page: 12, replacements: ['is'] }], analyzedAt: '2026-10-17T00:00:00.000Z' };
  let stored;
  db.execute = async (sql, params) => {
    if (sql.startsWith('INSERT')) { assert.match(sql, /ON DUPLICATE KEY UPDATE/); assert.equal(params[6], 98); stored = params[7]; return [{}]; }
    return [[{ result_json: stored }]];
  };
  await reports.save({ versionId: 1, fileUrl: 'a' }, result);
  assert.deepEqual(await reports.read({ versionId: 1, fileUrl: 'a' }), result);
  stored = JSON.parse(stored);
  assert.deepEqual(await reports.read({ versionId: 1, fileUrl: 'a' }), result);
});

test('analysis key changes when AI model, availability or enabled state changes without storing the API key', () => {
  const source = { versionId: 12, fileUrl: 'private/test.pdf' };
  const names = ['OPENAI_MODEL', 'OPENAI_API_KEY', 'GRAMMAR_AI_VALIDATION_ENABLED'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  try {
    process.env.OPENAI_MODEL = 'first-model'; process.env.OPENAI_API_KEY = 'first-secret';
    process.env.GRAMMAR_AI_VALIDATION_ENABLED = 'true';
    const key = reports.keyFor(source);
    process.env.OPENAI_API_KEY = 'different-secret'; assert.equal(reports.keyFor(source), key);
    delete process.env.OPENAI_API_KEY; assert.notEqual(reports.keyFor(source), key);
    process.env.OPENAI_API_KEY = 'first-secret';
    process.env.OPENAI_MODEL = 'second-model'; assert.notEqual(reports.keyFor(source), key);
    process.env.OPENAI_MODEL = 'first-model';
    process.env.GRAMMAR_AI_VALIDATION_ENABLED = 'false'; assert.notEqual(reports.keyFor(source), key);
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});
test('named lock uses one dedicated connection and always returns it', async () => {
  const calls = []; let released = 0, acquired = 1;
  db.getConnection = async () => ({ execute: async (sql, params) => { calls.push([sql, params]); return [[{ acquired }]]; }, release: () => released++ });
  const release = await reports.lock({ versionId: 1 }); await release();
  assert.match(calls[0][0], /GET_LOCK/); assert.match(calls[1][0], /RELEASE_LOCK/); assert.equal(released, 1);
  acquired = 0; assert.equal(await reports.lock({ versionId: 1 }), null); assert.equal(released, 2);
});
test('migration is additive and links cached results to exact manuscript versions', async () => {
  let sql;
  await require('../scripts/migrateGrammarCache')({ query: async value => { sql = value; } });
  assert.match(sql, /CREATE TABLE IF NOT EXISTS/); assert.match(sql, /REFERENCES manuscript_versions\(id\) ON DELETE CASCADE/);
  assert.doesNotMatch(sql, /DROP|TRUNCATE/);
});
