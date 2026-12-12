const db = require('../db/database');
const { fail } = require('../validators/historicalImportValidation');
const heldLocks = new WeakMap();
async function transaction(adminId, operation) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [authorized] = await connection.execute("SELECT id FROM users WHERE id=? AND role IN ('admin','administrator','library_staff') AND is_active=1 FOR SHARE", [adminId]);
    if (!authorized.length) fail('An active administrator or library staff account is required.', 403);
    const result = await operation(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') fail('A matching research record or original PDF already exists.', 409);
    throw error;
  } finally {
    try {
      const locks = heldLocks.get(connection) || [];
      heldLocks.delete(connection);
      await require('../services/manuscriptDuplicateService').unlock(connection, locks);
    } finally { connection.release(); }
  }
}
async function audit(connection, adminId, manuscriptId, action, description) {
  await connection.execute('INSERT INTO activity_logs(user_id,manuscript_id,action,description) VALUES(?,?,?,?)', [adminId, manuscriptId, action, JSON.stringify(description)]);
}
const FROM = `FROM manuscripts m LEFT JOIN users student ON student.id=m.student_id
  LEFT JOIN historical_imports h ON h.manuscript_id=m.id
  LEFT JOIN programs p ON p.id=COALESCE(h.program_id,student.program_id)
  LEFT JOIN departments d ON d.id=COALESCE(h.department_id,student.department_id)
  LEFT JOIN users adviser ON adviser.id=m.adviser_id`;
const FIELDS = `m.id,m.title,m.abstract,m.keywords,m.status,m.source_type,m.created_at,m.submitted_at,m.approved_at,m.academic_year,
  (CASE WHEN LENGTH(h.qr_svg)>0 THEN 1 ELSE 0 END) AS historical_qr_available,
  (m.approved_at IS NOT NULL AND EXISTS (SELECT 1 FROM manuscript_versions v
    JOIN reviews r ON r.manuscript_version_id=v.id WHERE v.manuscript_id=m.id
    AND v.version_number=m.current_version AND v.status='approved' AND r.reviewer_role='department_head'
    AND r.reviewer_id=m.department_head_id AND r.decision='approved' AND r.reviewed_at IS NOT NULL)) AS student_qr_eligible,
  (${require('./repositoryEligibility')}) AS repository_eligible,
  (SELECT q.verification_id FROM manuscript_versions v JOIN manuscript_verifications q ON q.manuscript_version_id=v.id
    WHERE v.manuscript_id=m.id AND v.version_number=m.current_version AND LENGTH(q.qr_svg)>0) AS student_verification_id,
  h.authors,h.adviser_name,h.head_name,h.research_year,h.source_information,h.approval_evidence,
  h.evidence_file_name,h.publication_authorized,h.access_level,h.imported_by,h.imported_at,
  h.verification_status,h.verified_by,h.verified_at,h.verification_notes,h.published_at,h.verification_id,h.metadata_revision,
  COALESCE(h.department_id,student.department_id) AS department_id,COALESCE(h.program_id,student.program_id) AS program_id,
  (SELECT v.file_name FROM manuscript_versions v WHERE v.manuscript_id=m.id AND v.version_number=m.current_version) AS file_name,
  d.name AS department,p.name AS program,CONCAT(adviser.first_name,' ',adviser.last_name) AS account_adviser`;
function parseList(value) { if (Array.isArray(value)) return value; try { return JSON.parse(value || '[]'); } catch { return (value || '').split(',').map(s => s.trim()).filter(Boolean); } }
async function present(rows, connection) {
  for (const row of rows) {
    row.keywords = parseList(row.keywords);
    if (row.source_type === 'historical_import') row.authors = parseList(row.authors);
    else {
      const [people] = await connection.execute(`SELECT CONCAT(u.first_name,' ',u.last_name) AS name FROM users u
        WHERE u.id=(SELECT student_id FROM manuscripts WHERE id=?) OR EXISTS
        (SELECT 1 FROM manuscript_members mm WHERE mm.manuscript_id=? AND mm.student_id=u.id)
        ORDER BY (u.id=(SELECT student_id FROM manuscripts WHERE id=?)) DESC,u.id`, [row.id,row.id,row.id]);
      row.authors = people.map(person => person.name);
      row.adviser_name = row.account_adviser;
    }
  }
  return rows;
}
async function detail(connection, id, lock = false) {
  const [rows] = await connection.execute(`SELECT ${FIELDS} ${FROM} WHERE m.id=?${lock ? ' FOR UPDATE' : ''}`, [id]);
  if (!rows[0]) fail('Research record not found.', 404);
  return (await present(rows, connection))[0];
}
async function options(connection) {
  const [departments] = await connection.execute('SELECT id,name,code FROM departments ORDER BY name');
  const [programs] = await connection.execute('SELECT id,name,code,department_id FROM programs ORDER BY name');
  return { departments, programs };
}
async function list(connection) {
  const [rows] = await connection.execute(`SELECT ${FIELDS} ${FROM} ORDER BY m.created_at DESC,m.id DESC`);
  return { records: await present(rows, connection), ...await options(connection) };
}
async function checkProgram(connection, input) {
  const [rows] = await connection.execute('SELECT id FROM programs WHERE id=? AND department_id=?', [input.programId, input.departmentId]);
  if (!rows.length) fail('The program must belong to the selected department.');
}
async function checkDuplicate(connection, title, excludeId = 0, hash = null) {
  const { normalizeTitle } = require('../utils/manuscriptDuplicates');
  const locks = await require('../services/manuscriptDuplicateService').lock(connection, title, hash);
  heldLocks.set(connection, [...(heldLocks.get(connection) || []), ...locks]);
  const [rows] = await connection.execute(`SELECT m.id,m.title,
    EXISTS (SELECT 1 FROM manuscript_versions v WHERE v.manuscript_id=m.id AND v.document_sha256=?) AS identical_pdf
    FROM manuscripts m WHERE m.id<>? FOR SHARE`, [hash, excludeId]);
  if (rows.some(row => normalizeTitle(row.title) === normalizeTitle(title) || Number(row.identical_pdf))) {
    fail('A matching manuscript title or original PDF already exists.', 409);
  }
}
async function details(connection, id) {
  const record = await detail(connection, id);
  const [versions] = await connection.execute('SELECT version_number,change_summary,created_at FROM manuscript_versions WHERE manuscript_id=? ORDER BY version_number DESC', [id]);
  const [reviews] = await connection.execute(`SELECT r.id,r.reviewer_role,r.decision,r.remarks,r.reviewed_at,v.version_number,
    CONCAT(u.first_name,' ',u.last_name) AS reviewer_name FROM reviews r
    JOIN manuscript_versions v ON v.id=r.manuscript_version_id LEFT JOIN users u ON u.id=r.reviewer_id
    WHERE v.manuscript_id=? ORDER BY COALESCE(r.reviewed_at,r.created_at) DESC,r.id DESC`, [id]);
  return { ...record, versions, reviews };
}
module.exports = { transaction, audit, detail, details, list, checkProgram, checkDuplicate, parseList };
