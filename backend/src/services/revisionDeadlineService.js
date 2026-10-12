const db = require("../db/database");
const revisionModel = require("../models/manuscriptRevisionModel");
const { validDate, todayInManila } = require("../utils/revisionDeadline");

function fail(message, statusCode) { const error = new Error(message); error.statusCode = statusCode; throw error; }

async function active(reviewerId, role, manuscriptId, connection = db, lock = false) {
  if (!["adviser", "department_head"].includes(role)) return null;
  // Lock manuscript before request, matching student resubmission's lock order.
  const [rows] = await connection.execute(
    `SELECT m.student_id FROM manuscripts m WHERE m.id = ? ${lock ? "FOR UPDATE" : ""}`, [manuscriptId],
  );
  if (!rows.length) return null;
  const context = await revisionModel.context(rows[0].student_id, manuscriptId, connection, lock);
  if (!context?.revision || context.revision.requested_by !== reviewerId || context.revision.reviewer_role !== role) return null;
  return context;
}

async function extend(reviewerId, role, manuscriptId, input) {
  if (!["adviser", "department_head"].includes(role)) fail("Reviewer access is required.", 403);
  if (!input || !Number.isSafeInteger(input.revisionId) || input.revisionId <= 0 || !Number.isSafeInteger(input.currentVersion) || input.currentVersion <= 0 || !validDate(input.dueDate)) {
    fail("A valid revisionId, currentVersion and YYYY-MM-DD dueDate are required.", 400);
  }
  if (input.dueDate <= todayInManila()) fail("The new deadline must be in the future.", 400);
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const context = await active(reviewerId, role, manuscriptId, connection, true);
    if (!context) fail("Only the responsible reviewer can extend an active revision request.", 403);
    const { manuscript, revision } = context;
    if (input.dueDate <= todayInManila()) fail("The new deadline must be in the future.", 400);
    if (revision.id !== input.revisionId || manuscript.current_version !== input.currentVersion) fail("The revision request has changed. Refresh before extending.", 409);
    if (revision.due_date && input.dueDate <= revision.due_date) fail("The new deadline must be later than the existing deadline.", 400);
    await connection.execute("UPDATE revision_requests SET due_date = ?, status = 'pending' WHERE id = ?", [input.dueDate, revision.id]);
    const description = `Revision request ${revision.id} deadline extended from ${revision.due_date || "unassigned"} to ${input.dueDate} (Asia/Manila).`;
    await connection.execute("INSERT INTO activity_logs (user_id, manuscript_id, action, description) VALUES (?, ?, 'revision_deadline_extended', ?)", [reviewerId, manuscriptId, description]);
    await connection.execute("INSERT INTO notifications (user_id, manuscript_id, title, message, type) VALUES (?, ?, 'Revision deadline extended', ?, 'revision')", [manuscript.student_id, manuscriptId, `The revision deadline for "${manuscript.title}" is now ${input.dueDate} (Philippine time).`]);
    await connection.commit();
    return { revisionId: revision.id, due_date: input.dueDate, current_version: manuscript.current_version };
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}
module.exports = { active, extend };
