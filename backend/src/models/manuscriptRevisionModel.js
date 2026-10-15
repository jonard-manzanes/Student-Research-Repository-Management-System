const db = require("../db/database");

async function context(studentId, manuscriptId, connection = db, lock = false) {
  const [rows] = await connection.execute(
    `SELECT id, student_id, adviser_id, department_head_id, status, current_version, title
     FROM manuscripts WHERE id = ? AND (student_id = ? OR EXISTS (
       SELECT 1 FROM manuscript_members member WHERE member.manuscript_id = manuscripts.id AND member.student_id = ?
     )) ${lock ? "FOR UPDATE" : ""}`,
    [manuscriptId, studentId, studentId],
  );
  if (!rows[0]) return null;
  const manuscript = rows[0];
  const role = manuscript.status === "revision_required" ? "adviser"
    : manuscript.status === "department_head_revision_required" ? "department_head" : null;
  if (!role) return { manuscript, revision: null };
  const reviewerId = role === "adviser" ? manuscript.adviser_id : manuscript.department_head_id;
  const [requests] = await connection.execute(
    `SELECT rr.id, rr.requested_by, rr.reviewer_role, rr.remarks, DATE_FORMAT(rr.due_date, '%Y-%m-%d') AS due_date
     FROM revision_requests rr
     INNER JOIN manuscript_versions v ON v.id = rr.manuscript_version_id
     INNER JOIN users reviewer ON reviewer.id = rr.requested_by AND reviewer.is_active = 1 AND reviewer.role = rr.reviewer_role
     WHERE rr.manuscript_id = ? AND v.manuscript_id = ? AND v.version_number = ?
       AND rr.reviewer_role = ? AND rr.requested_by = ? AND rr.status IN ('pending', 'overdue')
       AND (rr.reviewer_role <> 'department_head' OR reviewer.department_id = (SELECT student.department_id FROM users student WHERE student.id = ?))
     ORDER BY rr.created_at DESC, rr.id DESC LIMIT 1 ${lock ? "FOR UPDATE" : ""}`,
    [manuscriptId, manuscriptId, manuscript.current_version, role, reviewerId, manuscript.student_id],
  );
  let revision = requests[0] || null;
  if (revision && role === "department_head") {
    const [approvals] = await connection.execute(
      `SELECT r.id FROM reviews r INNER JOIN manuscript_versions v ON v.id = r.manuscript_version_id
       WHERE v.manuscript_id = ? AND v.version_number <= ?
         AND r.reviewer_role = 'adviser' AND r.reviewer_id = ? AND r.decision = 'approved' LIMIT 1`,
      [manuscriptId, manuscript.current_version, manuscript.adviser_id],
    );
    if (!approvals.length) revision = null;
  }
  return { manuscript, revision };
}

async function createVersion(connection, manuscript, revision, studentId, file, response) {
  const [versions] = await connection.execute(
    "SELECT MAX(version_number) AS latest FROM manuscript_versions WHERE manuscript_id = ?", [manuscript.id],
  );
  const number = Number(versions[0].latest || 0) + 1;
  const status = revision.reviewer_role === "adviser" ? "under_adviser_review" : "under_department_head_review";
  await connection.execute(
    `INSERT INTO manuscript_versions (manuscript_id, version_number, file_name, file_url, uploaded_by, change_summary, document_sha256, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'submitted')`,
    [manuscript.id, number, file.name, file.url, studentId, response || null, file.hash || null],
  );
  await connection.execute(
    "UPDATE manuscripts SET current_version = ?, status = ?, updated_at = NOW() WHERE id = ?",
    [number, status, manuscript.id],
  );
  // Resolve active requests for the version being replaced; retain every request and its feedback.
  await connection.execute(
    `UPDATE revision_requests rr INNER JOIN manuscript_versions v ON v.id = rr.manuscript_version_id
     SET rr.status = 'resolved', rr.resolved_at = NOW()
     WHERE rr.manuscript_id = ? AND v.manuscript_id = ? AND v.version_number = ?
       AND rr.status IN ('pending', 'overdue')`,
    [manuscript.id, manuscript.id, manuscript.current_version],
  );
  await connection.execute(
    `INSERT INTO activity_logs (user_id, manuscript_id, action, description)
     VALUES (?, ?, 'revision_submitted', ?)`,
    [studentId, manuscript.id, `Submitted version ${number} to the ${revision.reviewer_role === "adviser" ? "adviser" : "department head"}.`],
  );
  await connection.execute(
    `INSERT INTO notifications (user_id, manuscript_id, title, message, type)
     VALUES (?, ?, 'Manuscript revision submitted', ?, 'review')`,
    [revision.requested_by, manuscript.id, `A revised version of "${manuscript.title}" is ready for review.`],
  );
  return { manuscriptId: manuscript.id, current_version: number, status };
}

module.exports = { context, createVersion };
