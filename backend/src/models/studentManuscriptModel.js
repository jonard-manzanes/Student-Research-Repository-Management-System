const db = require('../db/database');
const { STATUS_GROUPS, SORTS } = require('../validators/studentManuscriptValidation');

// EXISTS avoids counting a lead author twice when they also have a membership row.
const ACCESS = '(m.student_id = ? OR EXISTS (SELECT 1 FROM manuscript_members mm WHERE mm.manuscript_id = m.id AND mm.student_id = ?))';
const FIELDS = `m.id, m.student_id, m.title, m.status, COALESCE(m.current_version, 1) AS current_version,
  m.submitted_at, m.created_at, m.updated_at,
  CONCAT(adviser.first_name, ' ', adviser.last_name) AS adviser_name,
  department.name AS department_name, program.name AS program_name,
  student.department_id, student.program_id, m.adviser_id, version.file_name`;
const JOINS = `FROM manuscripts m
  INNER JOIN users student ON student.id = m.student_id
  LEFT JOIN users adviser ON adviser.id = m.adviser_id
  LEFT JOIN departments department ON department.id = student.department_id
  LEFT JOIN programs program ON program.id = student.program_id
  LEFT JOIN manuscript_versions version ON version.manuscript_id = m.id AND version.version_number = m.current_version`;

async function assertActiveStudent(studentId, connection = db) {
  const [rows] = await connection.execute("SELECT id FROM users WHERE id = ? AND role = 'student' AND is_active = 1 LIMIT 1", [studentId]);
  if (!rows.length) {
    const error = new Error('An active student account is required.');
    error.statusCode = 403;
    throw error;
  }
}
function listWhere(studentId, options) {
  const params = [studentId, studentId];
  let where = ACCESS;
  if (options.search) {
    where += " AND m.title LIKE ? ESCAPE '!'";
    params.push('%' + options.search.replace(/[!%_]/g, character => '!' + character) + '%');
  }
  const statuses = STATUS_GROUPS[options.status];
  if (statuses.length) {
    where += ' AND m.status IN (' + statuses.map(() => '?').join(', ') + ')';
    params.push(...statuses);
  }
  return { where, params };
}
async function list(studentId, options, connection = db) {
  const { where, params } = listWhere(studentId, options);
  const [counts] = await connection.execute('SELECT COUNT(*) AS total FROM manuscripts m WHERE ' + where, params);
  const total = Number(counts[0].total);
  const page = Math.min(options.page, Math.max(1, Math.ceil(total / options.pageSize)));
  const [items] = await connection.execute(
    // approved_at lets list cards show when a manuscript was approved.
    'SELECT ' + FIELDS + ', m.approved_at ' + JOINS + ' WHERE ' + where + ' ORDER BY ' + SORTS[options.sort] +
    ' LIMIT ' + options.pageSize + ' OFFSET ' + ((page - 1) * options.pageSize), params);
  return { items, pagination: { page, pageSize: options.pageSize, total, totalPages: Math.ceil(total / options.pageSize) } };
}
async function statusCounts(studentId, connection = db) {
  const [rows] = await connection.execute('SELECT m.status, COUNT(*) AS count FROM manuscripts m WHERE ' + ACCESS + ' GROUP BY m.status', [studentId, studentId]);
  return rows;
}
async function actions(studentId, connection = db) {
  const [rows] = await connection.execute(
    `SELECT m.id, m.title, m.status, m.student_id, revision.remarks, DATE_FORMAT(revision.due_date, '%Y-%m-%d') AS due_date, revision.reviewer_role
     FROM manuscripts m
     LEFT JOIN revision_requests revision ON revision.id = (
       SELECT rr.id FROM revision_requests rr WHERE rr.manuscript_id = m.id AND rr.status IN ('pending', 'overdue')
       ORDER BY rr.created_at DESC, rr.id DESC LIMIT 1)
     WHERE ${ACCESS} AND m.status IN ('draft', 'revision_required', 'department_head_revision_required')
     ORDER BY CASE WHEN m.status = 'draft' THEN 1 ELSE 0 END, m.updated_at DESC, m.id DESC LIMIT 10`, [studentId, studentId]);
  return rows;
}
async function recentUpdates(studentId, connection = db) {
  const [rows] = await connection.execute(
    `SELECT * FROM (
      SELECT CONCAT('notification-', n.id) AS event_id, n.manuscript_id, n.title, n.message AS description, n.created_at, n.is_read
      FROM notifications n LEFT JOIN manuscripts m ON m.id = n.manuscript_id
      WHERE n.user_id = ? AND (n.manuscript_id IS NULL OR ${ACCESS})
      UNION ALL
      SELECT CONCAT('activity-', a.id), m.id, m.title, COALESCE(a.description, a.action), a.created_at, NULL
      FROM activity_logs a INNER JOIN manuscripts m ON m.id = a.manuscript_id WHERE ${ACCESS}
      UNION ALL
      SELECT CONCAT('submission-', m.id), m.id, m.title, 'Manuscript submitted', m.submitted_at, NULL
      FROM manuscripts m WHERE ${ACCESS} AND m.submitted_at IS NOT NULL
      UNION ALL
      SELECT CONCAT('review-', r.id), m.id, m.title,
        CONCAT(CASE WHEN r.reviewer_role = 'adviser' THEN 'Adviser' ELSE 'Department head' END, ' review: ', REPLACE(r.decision, '_', ' ')),
        COALESCE(r.reviewed_at, r.created_at), NULL
      FROM reviews r INNER JOIN manuscript_versions v ON v.id = r.manuscript_version_id
      INNER JOIN manuscripts m ON m.id = v.manuscript_id
      WHERE ${ACCESS} AND r.decision <> 'pending'
    ) events ORDER BY created_at DESC, event_id DESC LIMIT 8`,
    [studentId, studentId, studentId, studentId, studentId, studentId, studentId, studentId, studentId]);
  return rows;
}
async function detail(studentId, manuscriptId, connection = db, { includeUploaders = false, storedMemberOrder = false } = {}) {
  const [rows] = await connection.execute('SELECT ' + FIELDS + ', m.abstract, m.keywords, m.approved_at, m.archived_at ' + JOINS + ' WHERE m.id = ? AND ' + ACCESS + ' LIMIT 1', [manuscriptId, studentId, studentId]);
  if (!rows.length) return null;
  const [members] = await connection.execute(
    `SELECT u.id, u.first_name, u.middle_initial, u.last_name, mm.author_name, mm.is_lead FROM manuscript_members mm
     LEFT JOIN users u ON u.id = mm.student_id WHERE mm.manuscript_id = ? ORDER BY mm.is_lead DESC, ${storedMemberOrder ? "mm.id" : "COALESCE(u.last_name, mm.author_name), u.id"}`, [manuscriptId]);
  const [versions] = await connection.execute(
    'SELECT v.id, v.version_number, v.file_name, v.status, v.change_summary, v.created_at' +
    (includeUploaders ? ", CONCAT(u.first_name, ' ', u.last_name) AS uploaded_by_name" : '') +
    ' FROM manuscript_versions v' + (includeUploaders ? ' LEFT JOIN users u ON u.id=v.uploaded_by' : '') +
    ' WHERE v.manuscript_id = ? ORDER BY v.version_number DESC', [manuscriptId]);
  const [reviews] = await connection.execute(
    `SELECT r.id, r.reviewer_id, r.reviewer_role, r.decision, r.remarks, r.reviewed_at, r.created_at, v.version_number,
      CONCAT(u.first_name, ' ', u.last_name) AS reviewer_name FROM reviews r
     INNER JOIN manuscript_versions v ON v.id = r.manuscript_version_id
     INNER JOIN users u ON u.id = r.reviewer_id WHERE v.manuscript_id = ?
     ORDER BY COALESCE(r.reviewed_at, r.created_at) DESC, r.id DESC`, [manuscriptId]);
  const [revisions] = await connection.execute("SELECT id, manuscript_version_id, requested_by, (SELECT CONCAT(u.first_name, ' ', u.last_name) FROM users u WHERE u.id = requested_by) AS reviewer_name, reviewer_role, remarks, DATE_FORMAT(due_date, '%Y-%m-%d') AS due_date, status, created_at FROM revision_requests WHERE manuscript_id = ? ORDER BY created_at DESC, id DESC", [manuscriptId]);
  return { ...rows[0], members, versions, reviews, revisions };
}
async function currentPdf(studentId, manuscriptId) {
  const [rows] = await db.execute(
    `SELECT v.id, v.version_number, v.document_sha256, v.file_name, v.file_url FROM manuscripts m
     INNER JOIN manuscript_versions v ON v.manuscript_id = m.id AND v.version_number = m.current_version
     WHERE m.id = ? AND ${ACCESS} LIMIT 1`, [manuscriptId, studentId, studentId]);
  return rows[0] || null;
}
async function readSnapshot(operation) {
  const connection = await db.getConnection();
  try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await connection.beginTransaction();
    const result = await operation(connection);
    await connection.commit();
    return result;
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}
async function verification(studentId, manuscriptId, connection) {
  const [rows] = await connection.execute(`SELECT q.verification_id, q.verification_url, q.qr_svg, v.version_number
    FROM manuscripts m JOIN manuscript_versions v ON v.manuscript_id = m.id AND v.version_number = m.current_version
    JOIN manuscript_verifications q ON q.manuscript_version_id = v.id
    WHERE m.id = ? AND ${ACCESS} AND m.source_type = 'student_submission'
      AND m.approved_at IS NOT NULL AND v.status = 'approved' AND q.qr_svg IS NOT NULL
      AND LENGTH(q.qr_svg) > 0 AND ${require('./repositoryEligibility')}
      AND EXISTS (SELECT 1 FROM reviews r WHERE r.manuscript_version_id = v.id
        AND r.reviewer_role = 'department_head' AND r.reviewer_id = m.department_head_id
        AND r.decision = 'approved' AND r.reviewed_at IS NOT NULL)`, [manuscriptId, studentId, studentId]);
  return rows[0] || null;
}
module.exports = { assertActiveStudent, list, statusCounts, actions, recentUpdates, detail, currentPdf, readSnapshot, verification };
