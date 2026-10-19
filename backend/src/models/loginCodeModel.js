const db = require("../db/database");

async function countRecent(userId, purpose, minutes, connection = db) {
  const [rows] = await connection.execute(
    `SELECT COUNT(*) AS total FROM login_codes
     WHERE user_id = ? AND purpose = ? AND created_at > UTC_TIMESTAMP() - INTERVAL ? MINUTE`,
    [userId, purpose, minutes]
  );
  return Number(rows[0].total);
}

async function create({ userId, purpose, challengeHash, codeHash, ttlMinutes }, connection = db) {
  // A new code retires every earlier unused code of the same purpose for the account.
  await connection.execute(
    "UPDATE login_codes SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND purpose = ? AND used_at IS NULL",
    [userId, purpose]
  );
  await connection.execute(
    `INSERT INTO login_codes (user_id, purpose, challenge_hash, code_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, UTC_TIMESTAMP() + INTERVAL ? MINUTE, UTC_TIMESTAMP())`,
    [userId, purpose, challengeHash, codeHash, ttlMinutes]
  );
}

async function findValidForUpdate(challengeHash, purpose, connection) {
  const [rows] = await connection.execute(
    `SELECT c.id, c.user_id, c.code_hash, c.attempts FROM login_codes c
     JOIN users u ON u.id = c.user_id
     WHERE c.challenge_hash = ? AND c.purpose = ? AND c.used_at IS NULL
       AND c.expires_at > UTC_TIMESTAMP() AND u.is_active = 1
     LIMIT 1 FOR UPDATE`,
    [challengeHash, purpose]
  );
  return rows[0] || null;
}

/** Counts a wrong guess; the code stops working once it reaches maxAttempts. */
async function recordFailedAttempt({ id, maxAttempts }, connection) {
  await connection.execute(
    `UPDATE login_codes SET attempts = attempts + 1,
       used_at = IF(attempts >= ?, UTC_TIMESTAMP(), used_at)
     WHERE id = ?`,
    [maxAttempts, id]
  );
}

async function consume(id, connection) {
  await connection.execute("UPDATE login_codes SET used_at = UTC_TIMESTAMP() WHERE id = ?", [id]);
}

module.exports = { countRecent, create, findValidForUpdate, recordFailedAttempt, consume };
