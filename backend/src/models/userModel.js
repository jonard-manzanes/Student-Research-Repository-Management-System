const db = require("../db/database");

async function findByEmail(email) {
  const [rows] = await db.execute(
    `SELECT id, first_name, last_name, email, password_hash, role, is_active,
            created_at, updated_at
     FROM users
     WHERE email = ?
     LIMIT 1`,
    [email]
  );

  return rows[0] || null;
}

async function create({ firstName, lastName, email, passwordHash, role }) {
  const [result] = await db.execute(
    `INSERT INTO users (first_name, last_name, email, password_hash, role, is_active)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [firstName, lastName, email, passwordHash, role, 1]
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
