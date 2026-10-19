const { createHash } = require('node:crypto');
const { normalizeTitle, similarTitle } = require('../utils/manuscriptDuplicates');

async function lock(connection, title, hash) {
  const keys = ['title:' + createHash('sha256').update(normalizeTitle(title)).digest('hex')];
  if (hash) keys.push('pdf:' + hash);
  const held = [];
  try {
    for (const key of keys.sort()) {
      const [rows] = await connection.execute("SELECT GET_LOCK(SHA2(CONCAT(DATABASE(), ':submission:', ?), 256), 10) AS acquired", [key]);
      if (Number(rows[0].acquired) !== 1) throw Object.assign(new Error('Another submission is being checked. Please try again.'), { statusCode: 503 });
      held.push(key);
    }
    return held;
  } catch (error) { await unlock(connection, held); throw error; }
}
async function unlock(connection, held) {
  for (const key of [...held].reverse()) {
    await connection.execute("SELECT RELEASE_LOCK(SHA2(CONCAT(DATABASE(), ':submission:', ?), 256))", [key]);
  }
}
async function check(connection, { studentId, manuscriptId, title, hash, authorIds, acknowledged }) {
  const placeholders = authorIds.map(() => '?').join(',');
  const [rows] = await connection.execute(`SELECT m.id, m.title,
    (m.student_id IN (${placeholders}) OR EXISTS (SELECT 1 FROM manuscript_members mm WHERE mm.manuscript_id=m.id AND mm.student_id IN (${placeholders}))) AS group_overlap,
    (m.student_id=? OR EXISTS (SELECT 1 FROM manuscript_members mm WHERE mm.manuscript_id=m.id AND mm.student_id=?)) AS has_access,
    EXISTS (SELECT 1 FROM manuscript_versions v WHERE v.manuscript_id=m.id AND v.document_sha256=?) AS identical_pdf
    FROM manuscripts m WHERE ((m.source_type='student_submission' AND m.status<>'draft')
      OR (m.source_type='historical_import' AND m.status IN ('archived','repository_verified'))) AND m.id<>?`,
  [...authorIds, ...authorIds, studentId, studentId, hash || null, manuscriptId || 0]);
  const normalized = normalizeTitle(title);
  const confirmed = rows.filter(row => Number(row.identical_pdf) || (Number(row.group_overlap) && normalizeTitle(row.title) === normalized));
  if (confirmed.length) {
    const accessible = confirmed.find(row => Number(row.has_access));
    const groupMatch = confirmed.some(row => Number(row.group_overlap) && normalizeTitle(row.title) === normalized);
    const error = Object.assign(new Error(groupMatch
      ? 'A manuscript with this title and matching authors has already been submitted by a member of your research group. Please check with your co-authors before submitting again.'
      : 'This exact PDF has already been submitted. Please check with your co-authors before submitting again.'), {
      statusCode: 409, code: 'MANUSCRIPT_ALREADY_SUBMITTED', title: 'Manuscript Already Submitted',
      accessMessage: accessible ? undefined : 'If this is your group’s manuscript, request access from the existing manuscript owner or adviser.',
      existingManuscriptId: accessible?.id,
    });
    throw error;
  }
  if (!acknowledged && rows.some(row => similarTitle(normalized, normalizeTitle(row.title)))) {
    throw Object.assign(new Error('A manuscript with a similar title already exists. Please confirm that your research has not been submitted by another group member.'), {
      statusCode: 409, code: 'POSSIBLE_DUPLICATE_MANUSCRIPT', title: 'Possible Duplicate Manuscript',
    });
  }
}
module.exports = { lock, unlock, check };
