const db = require('../db/database');
const { createHash } = require('node:crypto');
const settings = () => ({ language: 'en-US', pipeline: 'layout-v3-ai', batchSize: 8000,
  ai: require('../services/grammarAiValidationService').settings(), checker: process.env.GRAMMAR_CHECKER_VERSION || '6.6' });
const keyFor = source => createHash('sha256').update(JSON.stringify([source.versionId, source.fileUrl, source.documentSha256 || null, settings()])).digest('hex');
async function read(source) {
  const [rows] = await db.execute('SELECT result_json FROM grammar_analysis_cache WHERE cache_key=?', [keyFor(source)]);
  const value = rows[0]?.result_json;
  return typeof value === 'string' ? JSON.parse(value) : value || null;
}
async function save(source, result) {
  await db.execute(`INSERT INTO grammar_analysis_cache (cache_key, manuscript_version_id, pdf_sha256, checker_version, settings_json, status, grammar_score, result_json, analyzed_at)
    VALUES (?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE pdf_sha256=VALUES(pdf_sha256), status=VALUES(status), grammar_score=VALUES(grammar_score), result_json=VALUES(result_json), analyzed_at=VALUES(analyzed_at)`,
  [keyFor(source), source.versionId, result.contentHash || source.documentSha256 || null, settings().checker, JSON.stringify(settings()), result.status, result.grammarScore ?? null, JSON.stringify(result), result.analyzedAt ? new Date(result.analyzedAt) : null]);
}
async function lock(source) {
  const connection = await db.getConnection(), name = keyFor(source);
  try {
    const [rows] = await connection.execute('SELECT GET_LOCK(?, 0) AS acquired', [name]);
    if (Number(rows[0].acquired) !== 1) { connection.release(); return null; }
    return async () => { try { await connection.execute('SELECT RELEASE_LOCK(?)', [name]); } finally { connection.release(); } };
  } catch (error) { connection.release(); throw error; }
}
module.exports = { keyFor, read, save, lock };
