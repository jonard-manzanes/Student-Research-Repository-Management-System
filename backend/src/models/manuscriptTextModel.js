const db = require('../db/database');
const { createHash } = require('node:crypto');
const { promisify } = require('node:util');
const zip = promisify(require('node:zlib').gzip), unzip = promisify(require('node:zlib').gunzip);
const PIPELINE = 'layout-v2';
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const identity = source => digest([source.versionId, source.fileUrl]);
async function read(source) {
  const [rows] = await db.execute(`SELECT cache_key,pdf_sha256,prepared_blob FROM manuscript_text_cache
    WHERE manuscript_version_id=? AND source_identity=? AND pipeline_version=?
    AND (? IS NULL OR pdf_sha256=?) ORDER BY created_at DESC LIMIT 1`,
  [source.versionId, identity(source), PIPELINE, source.documentSha256 || null, source.documentSha256 || null]);
  if (!rows[0]) return null;
  return { cacheKey: rows[0].cache_key, contentHash: rows[0].pdf_sha256, prepared: JSON.parse((await unzip(rows[0].prepared_blob)).toString()) };
}
async function locate(source) {
  const [rows] = await db.execute(`SELECT cache_key AS cacheKey,pdf_sha256 AS contentHash FROM manuscript_text_cache
    WHERE manuscript_version_id=? AND source_identity=? AND pipeline_version=? AND (? IS NULL OR pdf_sha256=?)
    ORDER BY created_at DESC LIMIT 1`, [source.versionId, identity(source), PIPELINE, source.documentSha256 || null, source.documentSha256 || null]);
  return rows[0] || null;
}
async function save(source, contentHash, prepared) {
  const cacheKey = digest([source.versionId, source.fileUrl, contentHash, PIPELINE]);
  await db.execute(`INSERT INTO manuscript_text_cache (cache_key,manuscript_version_id,source_identity,pipeline_version,pdf_sha256,prepared_blob)
    VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE prepared_blob=VALUES(prepared_blob)`,
  [cacheKey, source.versionId, identity(source), PIPELINE, contentHash, await zip(JSON.stringify(prepared))]);
  // Populate legacy fingerprint metadata only; never replace a recorded checksum or PDF.
  await db.execute('UPDATE manuscript_versions SET document_sha256=? WHERE id=? AND file_url=? AND document_sha256 IS NULL', [contentHash, source.versionId, source.fileUrl]);
  return { cacheKey, contentHash, prepared };
}
async function lock(source) {
  const connection = await db.getConnection(), key = digest(['text', identity(source)]);
  try {
    const [rows] = await connection.execute('SELECT GET_LOCK(?,120) AS acquired', [key]);
    if (Number(rows[0].acquired) !== 1) throw Object.assign(new Error('PDF extraction is busy. Please retry later.'), { statusCode: 503 });
    return async () => { try { await connection.execute('SELECT RELEASE_LOCK(?)', [key]); } finally { connection.release(); } };
  } catch (error) { connection.release(); throw error; }
}
async function features(cacheKey, algorithm) {
  const [rows] = await db.execute('SELECT feature_blob FROM similarity_text_features WHERE text_cache_key=? AND algorithm_version=?', [cacheKey, algorithm]);
  return rows[0] ? JSON.parse((await unzip(rows[0].feature_blob)).toString()) : null;
}
async function saveFeatures(cacheKey, algorithm, value) {
  await db.execute(`INSERT INTO similarity_text_features(text_cache_key,algorithm_version,terms_json,normalized_hash,feature_blob,eligible_words)
    VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE terms_json=VALUES(terms_json),normalized_hash=VALUES(normalized_hash),feature_blob=VALUES(feature_blob),eligible_words=VALUES(eligible_words)`,
  [cacheKey, algorithm, JSON.stringify(value.terms), value.normalizedHash, await zip(JSON.stringify(value)), value.wordCount]);
}
async function terms(cacheKey, algorithm) {
  const [rows] = await db.execute('SELECT terms_json,normalized_hash,eligible_words FROM similarity_text_features WHERE text_cache_key=? AND algorithm_version=?', [cacheKey, algorithm]);
  if (!rows[0]) return null;
  return { terms: typeof rows[0].terms_json === 'string' ? JSON.parse(rows[0].terms_json) : rows[0].terms_json, normalizedHash: rows[0].normalized_hash, wordCount: rows[0].eligible_words };
}
module.exports = { read, locate, save, lock, features, saveFeatures, terms, identity, digest, PIPELINE };
