const db = require("../db/database");

async function countRecent(userId, minutes, connection = db) {
  const [rows] = await connection.execute(
    `SELECT COUNT(*) AS total FROM email_verification_tokens
     WHERE user_id = ? AND created_at > UTC_TIMESTAMP() - INTERVAL ? MINUTE`,
    [userId, minutes]
  );
  return Number(rows[0].total);
}

async function create({ userId, tokenHash, ttlMinutes }, connection = db) {
  // A new link retires every earlier unused link for the account.
  await connection.execute(
    "UPDATE email_verification_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL",
    [userId]
  );
  await connection.execute(
    `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL ? MINUTE, UTC_TIMESTAMP())`,
    [userId, tokenHash, ttlMinutes]
  );
}

async function findValidForUpdate(tokenHash, connection) {
  const [rows] = await connection.execute(
    `SELECT id, user_id FROM email_verification_tokens
     WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()
     LIMIT 1 FOR UPDATE`,
    [tokenHash]
  );
  return rows[0] || null;
}

async function consumeAndVerify({ tokenId, userId }, connection) {
  await connection.execute(
    "UPDATE users SET email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP()) WHERE id = ?",
    [userId]
  );
  await connection.execute(
    "UPDATE email_verification_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL",
    [userId]
  );
}

module.exports = { countRecent, create, findValidForUpdate, consumeAndVerify };
