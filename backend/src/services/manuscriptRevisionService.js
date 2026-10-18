const { randomUUID } = require("node:crypto");
const { hashPdf } = require("../utils/manuscriptDuplicates");
const db = require("../db/database");
const studentModel = require("../models/studentManuscriptModel");
const model = require("../models/manuscriptRevisionModel");
const storage = require("./r2Service");
const { isExpired, DEADLINE_PASSED } = require("../utils/revisionDeadline");

function fail(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
}

async function resubmit(studentId, manuscriptId, input, file) {
  const connection = await db.getConnection();
  let objectKey;
  let uploaded = false;
  let committed = false;
  try {
    await connection.beginTransaction();
    await studentModel.assertActiveStudent(studentId, connection);
    const context = await model.context(studentId, manuscriptId, connection, true);
    if (!context) fail("Manuscript not found or you are not one of its research members.", 404);
    if (!context.revision) fail("This manuscript has no active revision request eligible for resubmission.", 409);
    if (isExpired(context.revision.due_date)) fail(DEADLINE_PASSED, 409);
    if (context.revision.id !== input.revisionId || context.manuscript.current_version !== input.currentVersion) {
      fail("The revision request has changed. Refresh the manuscript before submitting.", 409);
    }
    // The manuscript row stays locked through upload and commit, serializing retries and double clicks.
    objectKey = `students/${studentId}/manuscripts/${randomUUID()}.pdf`;
    const url = await storage.uploadPdf({ ...file, mimetype: "application/pdf" }, objectKey);
    uploaded = true;
    if (isExpired(context.revision.due_date)) fail(DEADLINE_PASSED, 409);
    const result = await model.createVersion(connection, context.manuscript, context.revision, studentId,
      { name: file.originalname, url, hash: hashPdf(file.buffer) }, input.response);
    await connection.commit();
    committed = true;
    require('./grammarService').scheduleUpload(studentId, manuscriptId, result.current_version);
    require('./similarityService').scheduleUpload(studentId, manuscriptId, result.current_version);
    return result;
  } catch (error) {
    await connection.rollback();
    if (uploaded && !committed) {
      try { await storage.deletePdf(objectKey); }
      catch (cleanupError) { console.error("Revision upload cleanup failed:", cleanupError.message); }
    }
    throw error;
  } finally { connection.release(); }
}

module.exports = { resubmit };
