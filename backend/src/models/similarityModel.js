const db = require('../db/database');
const { randomUUID } = require('node:crypto');
const { digest, identity } = require('./manuscriptTextModel');
const ELIGIBLE = require('./repositoryEligibility');
const { VERSION } = require('../services/similarityAlgorithm');
const parse = value => typeof value === 'string' ? JSON.parse(value) : value;
const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const JOINS = `FROM manuscripts m JOIN manuscript_versions v ON v.manuscript_id=m.id
  LEFT JOIN users student ON student.id=m.student_id LEFT JOIN historical_imports h ON h.manuscript_id=m.id`;
const FIELDS = `v.id AS versionId,v.version_number AS version,v.file_url AS fileUrl,v.document_sha256 AS documentSha256,
  m.id AS manuscriptId,m.student_id AS studentId,m.adviser_id AS adviserId,m.department_head_id AS headId,
  COALESCE(h.department_id,student.department_id) AS departmentId,m.status,m.title`;
async function actor(user) {
  const [rows] = await db.execute('SELECT id,role,department_id AS departmentId FROM users WHERE id=? AND role=? AND is_active=1', [user.id, user.role]);
  if (!rows[0]) throw fail('An active authorized account is required.', 403);
  return rows[0];
}
async function source(user, manuscriptId) {
  const person = await actor(user);
  let access, values;
  if (person.role === 'student') { access = '(m.student_id=? OR EXISTS (SELECT 1 FROM manuscript_members mm WHERE mm.manuscript_id=m.id AND mm.student_id=?))'; values = [person.id, person.id]; }
  else if (person.role === 'adviser') { access = "m.adviser_id=? AND m.status IN ('under_adviser_review','revision_required')"; values = [person.id]; }
  else if (person.role === 'department_head') { access = "COALESCE(h.department_id,student.department_id)=? AND m.status<>'draft'"; values = [person.departmentId]; }
  else if (['admin', 'administrator'].includes(person.role)) { access = '1=1'; values = []; }
  else throw fail('You cannot access similarity reports.', 403);
  const [rows] = await db.execute(`SELECT ${FIELDS} ${JOINS} WHERE m.id=? AND v.version_number=m.current_version AND ${access}`, [manuscriptId, ...values]);
  if (!rows[0]) throw fail('Manuscript version not found or access denied.', 404);
  return { source: rows[0], actor: person };
}
async function version(versionId) {
  const [rows] = await db.execute(`SELECT ${FIELDS} ${JOINS} WHERE v.id=?`, [versionId]);
  if (!rows[0]) throw fail('Manuscript version no longer exists.', 404);
  return rows[0];
}
async function corpus(target) {
  const [rows] = await db.execute(`SELECT ${FIELDS},(${ELIGIBLE}) AS repositoryEligible,
    d.name AS department,p.name AS program,COALESCE(h.research_year,YEAR(COALESCE(m.approved_at,m.archived_at,m.submitted_at))) AS researchYear,
    COALESCE(h.authors,(SELECT JSON_ARRAYAGG(CONCAT(u.first_name,' ',u.last_name)) FROM users u
      WHERE u.id=m.student_id OR EXISTS (SELECT 1 FROM manuscript_members mm WHERE mm.manuscript_id=m.id AND mm.student_id=u.id))) AS authors
    ${JOINS} LEFT JOIN departments d ON d.id=COALESCE(h.department_id,student.department_id)
    LEFT JOIN programs p ON p.id=COALESCE(h.program_id,student.program_id)
    WHERE v.version_number=m.current_version AND m.id<>? AND v.file_url IS NOT NULL
    AND ((${ELIGIBLE}) OR (m.source_type='student_submission' AND m.adviser_id=? AND student.department_id=?
      AND m.status IN ('under_adviser_review','revision_required')))
    AND NOT EXISTS (SELECT 1 FROM users member WHERE
      (member.id=m.student_id OR EXISTS (SELECT 1 FROM manuscript_members other_mm WHERE other_mm.manuscript_id=m.id AND other_mm.student_id=member.id))
      AND (member.id=? OR EXISTS (SELECT 1 FROM manuscript_members own_mm WHERE own_mm.manuscript_id=? AND own_mm.student_id=member.id)))
    ORDER BY m.id,v.id`, [target.manuscriptId, target.adviserId, target.departmentId, target.studentId, target.manuscriptId]);
  return rows.map(row => ({ ...row, authors: (parse(row.authors) || []).sort() }));
}
const revision = rows => digest(rows.map(row => [row.manuscriptId, row.versionId, row.fileUrl, row.documentSha256, row.status,
  row.repositoryEligible, row.adviserId, row.departmentId, row.title, row.authors, row.program, row.researchYear]));
function visible(person, candidate) {
  if (['admin', 'administrator'].includes(person.role)) return true;
  if (person.role === 'department_head') return candidate.departmentId === person.departmentId;
  return person.role === 'adviser' && (Boolean(Number(candidate.repositoryEligible)) || candidate.adviserId === person.id && ['under_adviser_review', 'revision_required'].includes(candidate.status));
}
function present(row) {
  if (!row) return null;
  return { id: row.id, versionId: row.manuscript_version_id, status: row.status, overallSimilarity: row.similarity_percentage === null ? null : Number(row.similarity_percentage),
    corpusRevision: row.corpus_revision, algorithmVersion: row.algorithm_version, analyzedAt: row.generated_at,
    error: row.error_message, ...parse(row.report_json || null) };
}
async function latest(target) {
  const [rows] = await db.execute(`SELECT * FROM similarity_reports WHERE manuscript_version_id=? AND source_identity=?
    AND algorithm_version=? AND (? IS NULL OR pdf_sha256=? OR pdf_sha256 IS NULL OR status IN ('pending','processing'))
    ORDER BY (status IN ('pending','processing')) DESC,updated_at DESC,id DESC LIMIT 1`,
  [target.versionId, identity(target), VERSION, target.documentSha256 || null, target.documentSha256 || null]);
  return rows[0] || null;
}
async function enqueue(target, corpusRevision, userId, refresh = false) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [versions] = await connection.execute('SELECT file_url FROM manuscript_versions WHERE id=? FOR UPDATE', [target.versionId]);
    if (!versions[0] || versions[0].file_url !== target.fileUrl) throw fail('The manuscript PDF changed. Reload the manuscript.', 409);
    const [existing] = await connection.execute(`SELECT * FROM similarity_reports WHERE manuscript_version_id=? AND source_identity=? AND algorithm_version=?
      ORDER BY (status IN ('pending','processing')) DESC,updated_at DESC,id DESC LIMIT 1`, [target.versionId, identity(target), VERSION]);
    const current = existing[0];
    if (current && (['pending', 'processing'].includes(current.status) || !refresh && current.status === 'completed' && current.corpus_revision === corpusRevision && (!target.documentSha256 || target.documentSha256 === current.pdf_sha256))) {
      await connection.commit(); return current;
    }
    const key = digest([target.versionId, identity(target), target.documentSha256, VERSION, corpusRevision]);
    await connection.execute(`INSERT INTO similarity_reports(manuscript_version_id,generated_by,status,analysis_key,source_identity,pdf_sha256,algorithm_version,corpus_revision)
      VALUES(?,?,'pending',?,?,?,?,?) ON DUPLICATE KEY UPDATE status='pending',report_json=NULL,error_message=NULL,similarity_percentage=NULL,generated_at=NULL,claim_token=NULL,lease_until=NULL`,
    [target.versionId, userId || null, key, identity(target), target.documentSha256 || null, VERSION, corpusRevision]);
    const [queued] = await connection.execute('SELECT * FROM similarity_reports WHERE analysis_key=?', [key]);
    await connection.commit(); return queued[0];
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
}
async function workerLock() {
  const connection = await db.getConnection();
  try {
    const [rows] = await connection.execute("SELECT GET_LOCK('internal-similarity-worker',0) AS acquired");
    if (Number(rows[0].acquired) !== 1) { connection.release(); return null; }
    return async () => { try { await connection.execute("SELECT RELEASE_LOCK('internal-similarity-worker')"); } finally { connection.release(); } };
  } catch (error) { connection.release(); throw error; }
}
async function claim() {
  const token = randomUUID();
  // The worker advisory lock serializes this small atomic claim across instances.
  const [rows] = await db.execute(`SELECT * FROM similarity_reports WHERE algorithm_version=?
    AND (status='pending' OR (status='processing' AND lease_until<NOW())) ORDER BY id LIMIT 1`, [VERSION]);
  if (!rows[0]) return null;
  await db.execute("UPDATE similarity_reports SET status='processing',claim_token=?,started_at=NOW(),lease_until=DATE_ADD(NOW(),INTERVAL 5 MINUTE) WHERE id=?", [token, rows[0].id]);
  return { ...rows[0], claim_token: token };
}
const heartbeat = job => db.execute('UPDATE similarity_reports SET lease_until=DATE_ADD(NOW(),INTERVAL 5 MINUTE) WHERE id=? AND claim_token=?', [job.id, job.claim_token]);
async function complete(job, target, report) {
  const key = digest([target.versionId, identity(target), report.contentHash, VERSION, report.corpusRevision]);
  await db.execute(`UPDATE similarity_reports SET status='completed',analysis_key=?,pdf_sha256=?,corpus_revision=?,report_json=?,similarity_percentage=?,
    generated_at=NOW(),finished_at=NOW(),lease_until=NULL,error_message=NULL WHERE id=? AND claim_token=?`,
  [key, report.contentHash, report.corpusRevision, JSON.stringify(report), report.overallSimilarity, job.id, job.claim_token]);
}
const failed = (job, message) => db.execute("UPDATE similarity_reports SET status='failed',error_message=?,finished_at=NOW(),lease_until=NULL WHERE id=? AND claim_token=?", [message.slice(0, 500), job.id, job.claim_token]);
async function failures() {
  const [rows] = await db.execute(`SELECT r.id,r.manuscript_version_id AS versionId,v.manuscript_id AS manuscriptId,r.error_message AS error,r.finished_at
    FROM similarity_reports r JOIN manuscript_versions v ON v.id=r.manuscript_version_id WHERE r.algorithm_version=? AND r.status='failed' ORDER BY r.id DESC LIMIT 100`, [VERSION]);
  return rows;
}
module.exports = { source, actor, version, corpus, revision, visible, latest, enqueue, present, workerLock, claim, heartbeat, complete, failed, failures, identity };
