const db = require("../db/database");
const duplicates = require("../services/manuscriptDuplicateService");
const assignmentModel = require("./adviserAssignmentModel");
const { formatPersonName } = require("../utils/personName");

async function getSubmissionOptions(studentId) {
  const [studentRows] = await db.execute(
    `SELECT id, program_id, department_id FROM users
     WHERE id = ? AND role = 'student' AND is_active = 1 LIMIT 1`,
    [studentId],
  );
  if (!studentRows[0]) return null;
  const [[students], [departments], [programs], [advisers]] = await Promise.all([
    db.execute(
      `SELECT id, first_name, middle_initial, last_name
       FROM users
       WHERE role = 'student' AND is_active = 1
       ORDER BY last_name, first_name`,
    ),
    db.execute(
      `SELECT id, name
       FROM departments
       ORDER BY name`,
    ),
    db.execute(
      `SELECT id, department_id, name, code
       FROM programs
       ORDER BY name`,
    ),
    db.execute(
      `SELECT id, first_name, last_name, department_id, program_id
       FROM users
       WHERE role = 'adviser' AND is_active = 1 AND account_status = 'approved' AND department_id = ?
       ORDER BY last_name, first_name`,
      [studentRows[0].department_id],
    ),
  ]);

  return {
    student: studentRows[0],
    students,
    departments,
    programs,
    advisers,
    adviserAssignment: await assignmentModel.studentStatus(studentId, db),
  };
}

async function saveManuscript({
  studentId,
  title,
  abstract,
  keywords,
  programId,
  departmentId,
  adviserId,
  authorIds,
  authors,
  fileName,
  fileUrl,
  manuscriptId,
  status,
  documentHash,
  storeFile,
  acknowledgePossibleDuplicate = false,
}) {
  const connection = await db.getConnection();
  const manuscriptStatus = status === "submitted" ? "under_adviser_review" : "draft";

  let held = [];
  try {
    if (manuscriptId && !storeFile) {
      const [saved] = await connection.execute("SELECT v.document_sha256 FROM manuscript_versions v JOIN manuscripts m ON m.id=v.manuscript_id WHERE m.id=? AND m.student_id=? AND m.status='draft' AND v.version_number=1", [manuscriptId,studentId]);
      documentHash = saved[0]?.document_sha256 || null;
    }
    if (status === 'submitted') held = await duplicates.lock(connection, title, documentHash);
    await connection.beginTransaction();

    // Serialize submission with assignment changes for every participating author.
    const lockedIds = [...new Set([studentId, ...(authorIds || [])])].sort((a, b) => a - b);
    await connection.execute(`SELECT id FROM users WHERE id IN (${lockedIds.map(() => '?').join(',')}) ORDER BY id FOR UPDATE`, lockedIds);

    const [studentRows] = await connection.execute(
      `SELECT id, program_id, department_id FROM users WHERE id = ? AND role = 'student' AND is_active = 1 FOR UPDATE`,
      [studentId],
    );
    const student = studentRows[0];
    if (!student) {
      const error = new Error("An active student account is required.");
      error.statusCode = 403;
      throw error;
    }
    if (!authorIds?.length) {
      const error = new Error("Select at least one student author.");
      error.statusCode = 400;
      throw error;
    }
    if (authorIds[0] !== studentId) {
      const error = new Error("Author 1 must be the authenticated student.");
      error.statusCode = 400;
      throw error;
    }
    if (new Set(authorIds || []).size !== (authorIds || []).length) {
      const error = new Error("Each student author may be selected only once.");
      error.statusCode = 400;
      throw error;
    }
    // Academic assignments belong to the account, never to the submitted form.
    if (!student.program_id || !student.department_id) {
      const error = new Error("Your program or department is missing. Contact the administrator to update your academic profile.");
      error.statusCode = 400;
      throw error;
    }
    if ((programId && programId !== student.program_id) || (departmentId && departmentId !== student.department_id)) {
      const error = new Error("Your academic profile has changed. Reload the page before submitting.");
      error.statusCode = 400;
      throw error;
    }
    programId = student.program_id;
    departmentId = student.department_id;
    const [programRows] = await connection.execute(
      "SELECT id FROM programs WHERE id = ? AND department_id = ? LIMIT 1",
      [programId, departmentId],
    );
    if (!programRows.length) {
      const error = new Error("Your program does not belong to your department. Contact the administrator to update your academic profile.");
      error.statusCode = 400;
      throw error;
    }
    const assignment = await assignmentModel.active(studentId, connection, true);
    const validAssignment = assignment && assignment.adviser_active && assignment.adviser_role === 'adviser' && assignment.department_id === student.department_id;
    if (status === 'submitted' && !validAssignment) {
      throw Object.assign(new Error('An approved research adviser assignment is required before submission.'), { statusCode: 409 });
    }
    // Submitted IDs never control ownership. Drafts may be saved before approval.
    adviserId = validAssignment ? assignment.adviser_id : null;

    if (adviserId) {
      const [adviserRows] = await connection.execute(
        `SELECT id
         FROM users
         WHERE id = ? AND role = 'adviser' AND is_active = 1 AND account_status = 'approved'
           AND department_id = ?
         LIMIT 1`,
        [adviserId, student.department_id],
      );
      if (adviserRows.length === 0) {
        const error = new Error("Select an active adviser from your department.");
        error.statusCode = 400;
        throw error;
      }
    }

    const registeredAuthorIds = (authors || []).map(author => author.userId).filter(Boolean);
    const uniqueAuthorIds = [...new Set([studentId, ...(authorIds || []), ...registeredAuthorIds])];
    const placeholders = uniqueAuthorIds.map(() => "?").join(", ");
    const [authorRows] = await connection.execute(
      `SELECT id
       FROM users
       WHERE id IN (${placeholders}) AND role = 'student' AND is_active = 1`,
      uniqueAuthorIds,
    );
    if (authorRows.length !== uniqueAuthorIds.length) {
      const error = new Error("One or more selected authors are not active student accounts.");
      error.statusCode = 400;
      throw error;
    }
    if (status === 'submitted') {
      const [conflicts] = await connection.execute(`SELECT sa.student_id FROM student_adviser_assignments sa
        WHERE sa.student_id IN (${placeholders}) AND sa.ended_at IS NULL AND sa.adviser_id<>?`, [...uniqueAuthorIds, adviserId]);
      if (conflicts.length) throw Object.assign(new Error('One or more coauthors are assigned to a different adviser. Ask your Department Head to resolve the assignments before submitting.'), { statusCode: 409 });
    }

    async function validateAndUpload() {
      if (status === 'submitted') await duplicates.check(connection, {studentId,manuscriptId,title,hash:documentHash,authorIds:uniqueAuthorIds,acknowledged:acknowledgePossibleDuplicate});
      if (storeFile) { const stored = await storeFile(); fileName=stored.fileName;fileUrl=stored.fileUrl; }
    }
    let savedManuscriptId = manuscriptId;
    if (savedManuscriptId) {
      const [existingRows] = await connection.execute(
        `SELECT id
         FROM manuscripts
         WHERE id = ? AND student_id = ? AND status = 'draft'
         LIMIT 1
         FOR UPDATE`,
        [savedManuscriptId, studentId],
      );
      if (existingRows.length === 0) {
        const error = new Error("The saved draft could not be found or is no longer editable.");
        error.statusCode = 404;
        throw error;
      }

      if (status === "submitted" && !fileUrl && !storeFile) {
        const [savedFiles] = await connection.execute(
          `SELECT id, document_sha256 FROM manuscript_versions WHERE manuscript_id = ? AND version_number = 1 LIMIT 1`,
          [savedManuscriptId],
        );
        if (savedFiles.length && savedFiles[0].document_sha256 !== documentHash) throw Object.assign(new Error("The saved PDF changed. Please retry your submission."), {statusCode:409});
        if (!savedFiles.length) {
          const error = new Error("Please attach a PDF manuscript.");
          error.statusCode = 400;
          throw error;
        }
      }

      await validateAndUpload();
      await connection.execute(
        `UPDATE manuscripts
         SET adviser_id = ?, title = ?, abstract = ?, keywords = ?,
             status = ?, submitted_at = ${status === "submitted" ? "NOW()" : "NULL"}
         WHERE id = ? AND student_id = ? AND status = 'draft'`,
        [adviserId || null, title, abstract || null, keywords || null, manuscriptStatus, savedManuscriptId, studentId],
      );
    } else {
      await validateAndUpload();
      const [manuscriptResult] = await connection.execute(
        `INSERT INTO manuscripts
           (student_id, adviser_id, title, abstract, keywords, status, current_version, submitted_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ${status === "submitted" ? "NOW()" : "NULL"})`,
        [studentId, adviserId || null, title, abstract || null, keywords || null, manuscriptStatus],
      );
      savedManuscriptId = manuscriptResult.insertId;
    }

    await connection.execute(
      `DELETE FROM manuscript_members WHERE manuscript_id = ?`,
      [savedManuscriptId],
    );
    const memberEntries = new Map();
    memberEntries.set(studentId, { studentId, name: null, isLead: 1 });
    for (const authorId of uniqueAuthorIds.filter(id => id !== studentId)) {
      memberEntries.set(authorId, { studentId: authorId, name: null, isLead: 0 });
    }
    for (const author of authors || []) {
      if (!author || typeof author.name !== 'string') continue;
      const name = formatPersonName(author.name);
      if (!name) continue;
      if (author.userId && memberEntries.has(author.userId)) {
        memberEntries.get(author.userId).name = name;
      } else if (author.userId) {
        memberEntries.set(author.userId, { studentId: author.userId, name, isLead: 0 });
      } else {
        const duplicate = [...memberEntries.values()].some(entry =>
          entry.studentId == null && entry.name?.toLocaleLowerCase() === name.toLocaleLowerCase());
        if (!duplicate) memberEntries.set(`name:${name.toLocaleLowerCase()}`, { studentId: null, name, isLead: 0 });
      }
    }
    const memberRows = [...memberEntries.values()];
    const memberPlaceholders = memberRows.map(() => "(?, ?, ?, ?)").join(", ");
    const memberValues = memberRows
      .flatMap(entry => [savedManuscriptId, entry.studentId, entry.isLead, entry.name]);
    await connection.execute(
      `INSERT INTO manuscript_members (manuscript_id, student_id, is_lead, author_name)
       VALUES ${memberPlaceholders}`,
      memberValues,
    );

    if (fileName && fileUrl) {
      const [versionRows] = await connection.execute(
        `SELECT id FROM manuscript_versions WHERE manuscript_id = ? AND version_number = 1 LIMIT 1`,
        [savedManuscriptId],
      );
      if (versionRows.length > 0) {
        await connection.execute(
          `UPDATE manuscript_versions
           SET file_name = ?, file_url = ?, uploaded_by = ?, document_sha256 = ?, status = 'submitted'
           WHERE id = ?`,
          [fileName, fileUrl, studentId, documentHash || null, versionRows[0].id],
        );
      } else {
        await connection.execute(
          `INSERT INTO manuscript_versions
             (manuscript_id, version_number, file_name, file_url, uploaded_by, document_sha256, status, created_at)
           VALUES (?, 1, ?, ?, ?, ?, 'submitted', NOW())`,
          [savedManuscriptId, fileName, fileUrl, studentId, documentHash || null],
        );
      }
    }

    await connection.commit();
    return savedManuscriptId;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    try { await duplicates.unlock(connection, held); }
    catch (error) { console.error('Submission lock cleanup failed:', error.code || 'database error'); connection.destroy?.(); }
    finally { connection.release(); }
  }
}

/**
 * Deletes a student's own unsubmitted draft. Members and versions cascade.
 * Returns the stored PDF URLs so the caller can remove the files afterwards.
 */
async function deleteDraft({ studentId, manuscriptId }) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT id FROM manuscripts
       WHERE id = ? AND student_id = ? AND status = 'draft' AND source_type = 'student_submission'
       LIMIT 1 FOR UPDATE`,
      [manuscriptId, studentId],
    );
    if (!rows.length) {
      throw Object.assign(new Error("The draft could not be found or can no longer be removed."), { statusCode: 404 });
    }
    const [files] = await connection.execute(
      `SELECT file_url FROM manuscript_versions WHERE manuscript_id = ? AND file_url IS NOT NULL`,
      [manuscriptId],
    );
    await connection.execute(
      `DELETE FROM manuscripts WHERE id = ? AND student_id = ? AND status = 'draft'`,
      [manuscriptId, studentId],
    );
    await connection.commit();
    return files.map((file) => file.file_url);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { getSubmissionOptions, saveManuscript, deleteDraft };
