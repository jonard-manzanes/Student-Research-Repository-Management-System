const db = require('../db/database');
async function list(manuscriptId) {
  const [rows] = await db.execute(`SELECT id, scope, term, rule_id AS ruleId, manuscript_version_id AS versionId,
    finding_id AS findingId, content_hash AS contentHash, created_by AS createdBy, created_at AS createdAt
    FROM grammar_ignore_preferences WHERE manuscript_id=? ORDER BY created_at,id`, [manuscriptId]);
  return rows;
}
async function save(manuscriptId, userId, preference) {
  await db.execute(`INSERT INTO grammar_ignore_preferences
    (id, manuscript_id, manuscript_version_id, scope, term, rule_id, finding_id, content_hash, created_by)
    VALUES (?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id=id`,
  [preference.id, manuscriptId, preference.versionId, preference.scope, preference.term, preference.ruleId, preference.findingId, preference.contentHash, userId]);
}
async function remove(manuscriptId, id) {
  await db.execute('DELETE FROM grammar_ignore_preferences WHERE manuscript_id=? AND id=?', [manuscriptId, id]);
}
module.exports = { list, save, remove };
