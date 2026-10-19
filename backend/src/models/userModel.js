const db = require("../db/database");

async function findByEmail(email) {
  const [rows] = await db.execute(
    `SELECT id, first_name, last_name, email, password_hash, role, is_active,
            email_verified_at, created_at, updated_at
     FROM users
     WHERE email = ?
     LIMIT 1`,
    [email]
  );

  return rows[0] || null;
}

async function create({ firstName, lastName, email, passwordHash, role, departmentId = null, programId = null }) {
  const [result] = await db.execute(
    // Self-registered accounts stay unverified until the emailed link is opened.
    `INSERT INTO users (first_name, last_name, email, password_hash, role, is_active, department_id, program_id, email_verified_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    [firstName, lastName, email, passwordHash, role, 1, departmentId, programId]
  );

  return result.insertId;
}

async function findSafeById(id) {
  const [rows] = await db.execute(
    `SELECT id, first_name, last_name, email, role, is_active, created_at, updated_at
     FROM users
     WHERE id = ?
     LIMIT 1`,
    [id]
  );

  return rows[0] || null;
}

module.exports = { findByEmail, create, findSafeById };
