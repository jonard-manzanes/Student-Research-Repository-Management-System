const db = require("../db/database");
const { capitalizePersonName } = require("../utils/personName");

async function findByEmail(email) {
  const [rows] = await db.execute(
    `SELECT id, first_name, middle_initial, last_name, student_number, email, password_hash, role, is_active,
            email_verified_at, account_status, rejection_reason, department_id, created_at, updated_at
     FROM users
     WHERE email = ?
     LIMIT 1`,
    [email]
  );

  return rows[0] || null;
}

async function create({ firstName, middleInitial = null, lastName, email, passwordHash, role, departmentId = null, programId = null }) {
  const [result] = await db.execute(
    // Self-registered accounts stay unverified until the emailed link is opened.
    `INSERT INTO users (first_name, middle_initial, last_name, email, password_hash, role, is_active, department_id, program_id, email_verified_at, account_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    [capitalizePersonName(firstName), middleInitial?.trim() ? capitalizePersonName(middleInitial) : null, capitalizePersonName(lastName), email, passwordHash, role, 1, departmentId, programId, role === "adviser" ? "pending" : "approved"]
  );

  return result.insertId;
}

async function findSafeById(id) {
  const [rows] = await db.execute(
    `SELECT id, first_name, middle_initial, last_name, student_number, email, role, is_active, account_status, rejection_reason, email_verified_at, department_id, created_at, updated_at
     FROM users
     WHERE id = ?
     LIMIT 1`,
    [id]
  );

  return rows[0] || null;
}

async function updatePassword(id, passwordHash) {
  const [result] = await db.execute(
    "UPDATE users SET password_hash = ? WHERE id = ? AND is_active = 1",
    [passwordHash, id]
  );
  return result.affectedRows > 0;
}

async function updateAccountInfo(id, firstName, lastName, studentNumber) {
  if (studentNumber !== undefined) {
    const [result] = await db.execute(
      "UPDATE users SET first_name = ?, last_name = ?, student_number = ? WHERE id = ? AND is_active = 1 AND role = 'student'",
      [firstName, lastName, studentNumber, id]
    );
    return result.affectedRows > 0;
  }
  const [result] = await db.execute(
    "UPDATE users SET first_name = ?, last_name = ? WHERE id = ? AND is_active = 1",
    [firstName, lastName, id]
  );
  return result.affectedRows > 0;
}

module.exports = { findByEmail, create, findSafeById, updatePassword, updateAccountInfo };
