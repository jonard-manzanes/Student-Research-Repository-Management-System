const db = require('../db/database');

async function assertActiveAdviser(adviserId, connection) {
  const [rows] = await connection.execute("SELECT id FROM users WHERE id = ? AND role = 'adviser' AND is_active = 1 LIMIT 1", [adviserId]);
  if (!rows.length) {
    const error = new Error('An active adviser account is required.');
    error.statusCode = 403;
    throw error;
  }
}

async function summary(adviserId, connection) {
  const [rows] = await connection.execute(
    `SELECT
      (SELECT COUNT(*) FROM manuscripts m WHERE m.adviser_id = ? AND m.status = 'under_adviser_review') AS pendingReviews,
      (SELECT COUNT(*) FROM revision_requests rr INNER JOIN manuscripts m ON m.id = rr.manuscript_id
       WHERE rr.requested_by = ? AND rr.reviewer_role = 'adviser' AND rr.status IN ('pending', 'overdue') AND m.adviser_id = ?) AS revisionRequests,
      (SELECT COUNT(*) FROM manuscripts m WHERE m.adviser_id = ?
       AND m.status IN ('revision_required', 'department_head_revision_required')) AS revisionManuscripts,
      (SELECT COUNT(DISTINCT v.manuscript_id) FROM reviews r
       INNER JOIN manuscript_versions v ON v.id = r.manuscript_version_id
       WHERE r.reviewer_id = ? AND r.reviewer_role = 'adviser' AND r.decision = 'approved') AS approvedManuscripts,
      (SELECT COUNT(*) FROM users student WHERE student.role = 'student' AND student.is_active = 1 AND (
        EXISTS (SELECT 1 FROM manuscripts m WHERE m.adviser_id = ? AND m.student_id = student.id)
        OR EXISTS (SELECT 1 FROM manuscript_members mm INNER JOIN manuscripts m ON m.id = mm.manuscript_id
                   WHERE m.adviser_id = ? AND mm.student_id = student.id)
        OR EXISTS (SELECT 1 FROM student_adviser_assignments sa WHERE sa.adviser_id=? AND sa.student_id=student.id AND sa.ended_at IS NULL))) AS assignedStudents`,
    [adviserId, adviserId, adviserId, adviserId, adviserId, adviserId, adviserId, adviserId],
  );
  return Object.fromEntries(Object.entries(rows[0]).map(([key, value]) => [key, Number(value)]));
}

// Latest adviser-approved manuscripts still assigned to this adviser, newest approval first.
async function recentlyApproved(adviserId, connection, limit = 3) {
  const [rows] = await connection.execute(
    `SELECT m.id, m.title, m.status, m.current_version,
            CONCAT(student.first_name, ' ', student.last_name) AS student_name,
            approval.approved_at
     FROM manuscripts m
     INNER JOIN users student ON student.id = m.student_id
     INNER JOIN (SELECT v.manuscript_id, MAX(r.reviewed_at) AS approved_at FROM reviews r
                 INNER JOIN manuscript_versions v ON v.id = r.manuscript_version_id
                 WHERE r.reviewer_role = 'adviser' AND r.decision = 'approved'
                 GROUP BY v.manuscript_id) approval ON approval.manuscript_id = m.id
     WHERE m.adviser_id = ? AND m.status IN ('adviser_approved', 'under_department_head_review', 'approved', 'archived')
     ORDER BY approval.approved_at DESC, m.id DESC
     LIMIT ${Number(limit)}`,
    [adviserId],
  );
  return rows;
}

// Latest submissions and review decisions on this adviser's manuscripts.
async function recentActivity(adviserId, connection, limit = 3) {
  const [rows] = await connection.execute(
    `SELECT * FROM (
       SELECT CONCAT('submission-', m.id) AS id, m.id AS manuscript_id, m.title, 'submitted' AS kind,
              CONCAT(student.first_name, ' ', student.last_name) AS actor_name, m.submitted_at AS occurred_at
       FROM manuscripts m INNER JOIN users student ON student.id = m.student_id
       WHERE m.adviser_id = ? AND m.submitted_at IS NOT NULL
       UNION ALL
       SELECT CONCAT('review-', r.id), m.id, m.title, r.decision,
              CONCAT(reviewer.first_name, ' ', reviewer.last_name), COALESCE(r.reviewed_at, r.created_at)
       FROM reviews r
       INNER JOIN manuscript_versions v ON v.id = r.manuscript_version_id
       INNER JOIN manuscripts m ON m.id = v.manuscript_id
       INNER JOIN users reviewer ON reviewer.id = r.reviewer_id
       WHERE m.adviser_id = ?
     ) events
     WHERE occurred_at IS NOT NULL
     ORDER BY occurred_at DESC, id DESC
     LIMIT ${Number(limit)}`,
    [adviserId, adviserId],
  );
  return rows;
}

async function readSnapshot(operation) {
  const connection = await db.getConnection();
  try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await connection.beginTransaction();
    const result = await operation(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

module.exports = { assertActiveAdviser, summary, recentlyApproved, recentActivity, readSnapshot };
