const db = require("../db/database");
function fail(message, statusCode = 400) { throw Object.assign(new Error(message), { statusCode }); }
function validateIds(input) {
  if (!Number.isSafeInteger(input.department_id) || input.department_id < 1 || !Number.isSafeInteger(input.program_id) || input.program_id < 1) fail("Select a valid department and program.");
}
async function validateSelection(input, connection = db) {
  validateIds(input);
  const [rows] = await connection.execute("SELECT p.id FROM programs p INNER JOIN departments d ON d.id = p.department_id WHERE p.id = ? AND d.id = ?", [input.program_id, input.department_id]);
  if (!rows.length) fail("The selected program must belong to the selected department.");
}
async function options() {
  const [[departments], [programs]] = await Promise.all([db.execute("SELECT id, name FROM departments ORDER BY name"), db.execute("SELECT id, department_id, name, code FROM programs ORDER BY name")]);
  return { departments, programs };
}
async function update(studentId, input) {
  validateIds(input);
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [students] = await connection.execute("SELECT id FROM users WHERE id = ? AND role = 'student' AND is_active = 1 FOR UPDATE", [studentId]);
    if (!students.length) fail("An active student account is required.", 403);
    await validateSelection(input, connection);
    await connection.execute("UPDATE users SET department_id = ?, program_id = ? WHERE id = ?", [input.department_id, input.program_id, studentId]);
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}
module.exports = { validateIds, validateSelection, options, update };
