const db = require('../db/database');
async function currentVersion(user, id) {
  const access = user.role === 'student' ? '(m.student_id = ? OR EXISTS (SELECT 1 FROM manuscript_members mm WHERE mm.manuscript_id=m.id AND mm.student_id = ?))'
    : user.role === 'adviser' ? "m.adviser_id = ? AND m.status IN ('under_adviser_review','revision_required')" : 'm.department_head_id = ?';
  const params = user.role === 'student' ? [user.id, id, user.id, user.id] : [user.id, id, user.id];
  const [rows] = await db.execute(`SELECT v.id AS versionId, v.version_number AS version, v.file_url AS fileUrl, v.document_sha256 AS documentSha256, m.id AS manuscriptId
    FROM manuscripts m INNER JOIN manuscript_versions v ON v.manuscript_id=m.id AND v.version_number=m.current_version
    INNER JOIN users actor ON actor.id=? AND actor.is_active=1 AND actor.role='${user.role === 'student' ? 'student' : user.role === 'adviser' ? 'adviser' : 'department_head'}'
    WHERE m.id=? AND ${access} LIMIT 1`, params);
  return rows[0] || null;
}
module.exports = { currentVersion };
