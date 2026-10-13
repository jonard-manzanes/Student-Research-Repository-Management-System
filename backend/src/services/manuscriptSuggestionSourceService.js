const model = require('../models/studentManuscriptModel');
const db = require('../db/database');
const storage = require('./r2Service');
const { failure } = require('./pdfTextService');

async function source(studentId, body = {}, file) {
  await model.assertActiveStudent(studentId);
  const id = body.manuscriptId ? Number(body.manuscriptId) : null;
  if (id !== null && (!Number.isSafeInteger(id) || id <= 0)) throw failure('Invalid draft identifier.', 400);
  if (typeof body.title !== 'string' || body.title.length > 500 ||
    (body.abstract !== undefined && (typeof body.abstract !== 'string' || body.abstract.length > 10000))) {
    throw failure('Invalid title or abstract length.', 400);
  }
  let draft;
  if (id) {
    const [rows] = await db.execute("SELECT id FROM manuscripts WHERE id = ? AND student_id = ? AND status = 'draft' LIMIT 1", [id, studentId]);
    if (!rows.length) throw failure('Editable manuscript draft not found.', 404);
    if (!file) draft = await model.currentPdf(studentId, id);
  }
  let buffer = file?.buffer;
  if (!buffer && draft?.file_url) {
    const object = await storage.getPdfObject(draft.file_url);
    const chunks = []; let size = 0;
    for await (const chunk of object.Body) {
      size += chunk.length;
      if (size > 50 * 1024 * 1024) { object.Body.destroy?.(); throw failure('The PDF must be 50 MB or smaller.', 400); }
      chunks.push(chunk);
    }
    buffer = Buffer.concat(chunks);
  }
  if (!buffer) throw failure('Please attach a manuscript PDF first.', 400);
  return { buffer, title: body.title, abstract: body.abstract || '' };
}
module.exports = { source };
