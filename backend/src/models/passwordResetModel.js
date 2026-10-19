const db = require("../db/database");

async function countRecent(userId, minutes, connection = db) {
  const [rows] = await connection.execute(
    `SELECT COUNT(*) AS total FROM password_reset_tokens
     WHERE user_id = ? AND created_at > UTC_TIMESTAMP() - INTERVAL ? MINUTE`,
    [userId, minutes]
  );
  return Number(rows[0].total);
}

async function create({ userId, tokenHash, ttlMinutes }, connection = db) {
  // Issuing a new link retires every earlier unused link for the account.
  await connection.execute(
    "UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL",
    [userId]
  );
  await connection.execute(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL ? MINUTE, UTC_TIMESTAMP())`,
    [userId, tokenHash, ttlMinutes]
  );
}

async function findValidForUpdate(tokenHash, connection) {
  const [rows] = await connection.execute(
    `SELECT t.id, t.user_id FROM password_reset_tokens t
     JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = ? AND t.used_at IS NULL AND t.expires_at > UTC_TIMESTAMP() AND u.is_active = 1
     LIMIT 1 FOR UPDATE`,
    [tokenHash]
  );
  return rows[0] || null;
}

// Proving access to the inbox also verifies the email; outstanding reset links stop working.
async function setPassword({ userId, passwordHash }, connection) {
  await connection.execute(
    "UPDATE users SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP()) WHERE id = ?",
    [passwordHash, userId]
  );
  await connection.execute(
    "UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL",
    [userId]
  );
}

async function consumeAndSetPassword({ tokenId, userId, passwordHash }, connection) {
  await connection.execute("UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ?", [tokenId]);
  await setPassword({ userId, passwordHash }, connection);
}

module.exports = { countRecent, create, findValidForUpdate, setPassword, consumeAndSetPassword };
