const db = require("../db/database");
const { notifyStudents } = require('./manuscriptNotificationModel');

async function listForAdviser(adviserId, connection = db) {
  const [rows] = await connection.execute(
    `SELECT m.id, m.title, m.student_id, m.current_version, m.submitted_at, m.status,
            version.created_at AS version_created_at,
            CONCAT(student.first_name, ' ', student.last_name) AS student_name,
            program.name AS program_name, department.name AS department_name
     FROM manuscripts AS m
     INNER JOIN users AS student ON student.id = m.student_id
     LEFT JOIN programs AS program ON program.id = student.program_id
     LEFT JOIN departments AS department ON department.id = student.department_id
     LEFT JOIN manuscript_versions AS version ON version.manuscript_id = m.id AND version.version_number = m.current_version
     WHERE m.adviser_id = ? AND m.status = 'under_adviser_review'
     ORDER BY m.submitted_at ASC, m.id ASC`,
    [adviserId],
  );
  return rows;
}

async function getReviewableManuscript(adviserId, manuscriptId) {
  const [manuscripts] = await db.execute(
    `SELECT m.id, m.student_id, m.adviser_id, m.department_head_id, m.title,
            m.abstract, m.keywords, m.status, m.current_version, m.submitted_at,
            m.approved_at, m.created_at, m.updated_at,
            student.first_name AS student_first_name,
            student.last_name AS student_last_name, student.email AS student_email,
            student.program_id, student.department_id,
            program.name AS program_name, program.code AS program_code,
            department.name AS department_name,
            adviser.first_name AS adviser_first_name,
            adviser.last_name AS adviser_last_name,
            adviser.email AS adviser_email,
            version.id AS version_id, version.version_number,
            version.file_name, version.file_url, version.status AS version_status,
            version.created_at AS version_created_at
     FROM manuscripts AS m
     INNER JOIN users AS student ON student.id = m.student_id
     LEFT JOIN programs AS program ON program.id = student.program_id
     LEFT JOIN departments AS department ON department.id = student.department_id
     LEFT JOIN users AS adviser ON adviser.id = m.adviser_id
     LEFT JOIN manuscript_versions AS version
       ON version.manuscript_id = m.id AND version.version_number = m.current_version
     WHERE m.id = ? AND m.adviser_id = ? AND m.status <> 'draft'
     LIMIT 1`,
    [manuscriptId, adviserId],
  );
  if (!manuscripts[0]) return null;

  const [members] = await db.execute(
    `SELECT u.id, u.first_name, u.last_name, u.email, mm.is_lead
     FROM manuscript_members AS mm
     INNER JOIN users AS u ON u.id = mm.student_id
     WHERE mm.manuscript_id = ?
     ORDER BY mm.is_lead DESC, u.last_name, u.first_name`,
    [manuscriptId],
  );
  const [versions] = await db.execute(
    `SELECT id, version_number, file_name, status, change_summary, created_at
     FROM manuscript_versions
     WHERE manuscript_id = ?
     ORDER BY version_number DESC`,
    [manuscriptId],
  );
  const currentVersionId = manuscripts[0].version_id;
  const [similarityReports] = currentVersionId
    ? await db.execute(
      `SELECT id, similarity_percentage, report_file_url, status, generated_at, created_at
       FROM similarity_reports
       WHERE manuscript_version_id = ?
       ORDER BY COALESCE(generated_at, created_at) DESC`,
      [currentVersionId],
    )
    : [[]];
  const [reviews] = await db.execute(
    `SELECT r.id, r.reviewer_role, r.decision, r.remarks, r.reviewed_at,
            r.created_at, CONCAT(u.first_name, ' ', u.last_name) AS reviewer_name
     FROM reviews AS r
     INNER JOIN manuscript_versions AS v ON v.id = r.manuscript_version_id
     INNER JOIN users AS u ON u.id = r.reviewer_id
     WHERE v.manuscript_id = ?
     ORDER BY COALESCE(r.reviewed_at, r.created_at) DESC`,
    [manuscriptId],
  );

  const revisionContext = await require("../services/revisionDeadlineService").active(adviserId, "adviser", manuscriptId);
  return {
    activeRevision: revisionContext?.revision ?? null,
    ...manuscripts[0],
    members,
    versions,
    similarityReports,
    reviews,
  };
}

async function getCurrentPdf(adviserId, manuscriptId) {
  const [rows] = await db.execute(
    `SELECT v.id, v.version_number, v.document_sha256, v.file_name, v.file_url
     FROM manuscripts AS m
     INNER JOIN manuscript_versions AS v
       ON v.manuscript_id = m.id AND v.version_number = m.current_version
     WHERE m.id = ? AND m.adviser_id = ? AND m.status <> 'draft'
     LIMIT 1`,
    [manuscriptId, adviserId],
  );
  return rows[0] || null;
}

async function getPdfVersion(adviserId, manuscriptId, versionId) {
  const [rows] = await db.execute(
    `SELECT v.id, v.version_number, v.document_sha256, v.file_name, v.file_url
     FROM manuscripts AS m
     INNER JOIN manuscript_versions AS v ON v.manuscript_id = m.id
     WHERE m.id = ? AND m.adviser_id = ? AND m.status <> 'draft'
       AND v.id = ? AND v.file_url IS NOT NULL
     LIMIT 1`,
    [manuscriptId, adviserId, versionId],
  );
  return rows[0] || null;
}

async function applyReviewDecision({ adviserId, manuscriptId, decision, remarks, dueDate }) {
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const [manuscripts] = await connection.execute(
      `SELECT id, student_id, department_head_id, title, current_version
       FROM manuscripts
       WHERE id = ? AND adviser_id = ? AND status = 'under_adviser_review'
       LIMIT 1
       FOR UPDATE`,
      [manuscriptId, adviserId],
    );
    const manuscript = manuscripts[0];
    if (!manuscript) {
      const error = new Error("This manuscript is no longer assigned to you for adviser review.");
      error.statusCode = 404;
      throw error;
    }

    const [versions] = await connection.execute(
      `SELECT id
       FROM manuscript_versions
       WHERE manuscript_id = ? AND version_number = ?
       LIMIT 1`,
      [manuscriptId, manuscript.current_version],
    );
    const versionId = versions[0]?.id;
    if (!versionId) {
      const error = new Error("The current manuscript version could not be found.");
      error.statusCode = 409;
      throw error;
    }

    const [existingReviews] = await connection.execute(
      `SELECT id FROM reviews
       WHERE manuscript_version_id = ? AND reviewer_id = ? AND reviewer_role = 'adviser'
       LIMIT 1`,
      [versionId, adviserId],
    );
    if (existingReviews.length > 0) {
      const error = new Error("You have already reviewed this manuscript version.");
      error.statusCode = 409;
      throw error;
    }

    if (decision === "revision_required") {
      await connection.execute(
        `INSERT INTO revision_requests
           (manuscript_id, manuscript_version_id, requested_by, reviewer_role, remarks, due_date, status, created_at)
         VALUES (?, ?, ?, 'adviser', ?, ?, 'pending', NOW())`,
        [manuscriptId, versionId, adviserId, remarks, dueDate],
      );
      await connection.execute(
        `INSERT INTO reviews
           (manuscript_version_id, reviewer_id, reviewer_role, decision, remarks, reviewed_at, created_at)
         VALUES (?, ?, 'adviser', 'revision_required', ?, NOW(), NOW())`,
        [versionId, adviserId, remarks],
      );
      await connection.execute(
        `UPDATE manuscripts SET status = 'revision_required' WHERE id = ?`,
        [manuscriptId],
      );
      await notifyStudents(connection, manuscriptId, manuscript.student_id,
        'Manuscript revision requested', `${remarks}\n\nRevision due date: ${dueDate}.`, 'revision');
      await connection.execute(
        `INSERT INTO activity_logs (user_id, manuscript_id, action, description, created_at)
         VALUES (?, ?, 'revision_requested', ?, NOW())`,
        [adviserId, manuscriptId, `Due ${dueDate}. ${remarks}`],
      );
    } else {
      const [studentDepartments] = await connection.execute("SELECT department_id FROM users WHERE id = ? LIMIT 1", [manuscript.student_id]);
      const studentDepartmentId = studentDepartments[0]?.department_id;
      const [assignedHeads] = await connection.execute(
        `SELECT id
         FROM users
         WHERE id = ? AND role = 'department_head' AND is_active = 1 AND department_id = ?
         LIMIT 1`,
        [manuscript.department_head_id, studentDepartmentId ?? null],
      );
      let departmentHeadId = assignedHeads[0]?.id;
      if (!departmentHeadId) {
        if (studentDepartments[0]?.department_id) {
          const [heads] = await connection.execute(
            `SELECT id FROM users
             WHERE role = 'department_head' AND is_active = 1 AND department_id = ?
             ORDER BY id ASC LIMIT 1`,
            [studentDepartments[0].department_id],
          );
          departmentHeadId = heads[0]?.id;
        }
      }
      if (!departmentHeadId) {
        const error = new Error("No active department head is assigned to receive this manuscript.");
        error.statusCode = 409;
        throw error;
      }

      await connection.execute(
        `INSERT INTO reviews
           (manuscript_version_id, reviewer_id, reviewer_role, decision, remarks, reviewed_at, created_at)
         VALUES (?, ?, 'adviser', 'approved', ?, NOW(), NOW())`,
        [versionId, adviserId, remarks],
      );
      await connection.execute(
        `UPDATE manuscripts
         SET status = 'under_department_head_review', department_head_id = ?
         WHERE id = ?`,
        [departmentHeadId, manuscriptId],
      );
      await connection.execute(
        `UPDATE manuscript_versions SET status = 'under_review' WHERE id = ?`,
        [versionId],
      );
      await connection.execute(
        `INSERT INTO notifications (user_id, manuscript_id, title, message, type, created_at)
         VALUES (?, ?, 'Manuscript awaiting department review', ?, 'review', NOW())`,
        [departmentHeadId, manuscriptId, `The manuscript "${manuscript.title}" was approved by its adviser.`],
      );
      await notifyStudents(connection, manuscriptId, manuscript.student_id,
        'Manuscript approved by adviser', `Version ${manuscript.current_version} of "${manuscript.title}" was approved by your adviser and forwarded to the department head for review.`, 'review');
      await connection.execute(
        `INSERT INTO activity_logs (user_id, manuscript_id, action, description, created_at)
         VALUES (?, ?, 'adviser_approved', ?, NOW())`,
        [adviserId, manuscriptId, `Approved version ${manuscript.current_version}.`],
      );
    }

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  listForAdviser,
  getReviewableManuscript,
  getCurrentPdf,
  getPdfVersion,
  applyReviewDecision,
};
