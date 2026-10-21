const db = require('../db/database');

// One row per device token; a token signed in by another account moves to it.
async function save(userId, token, platform, connection = db) {
  await connection.execute(
    `INSERT INTO push_tokens (user_id, token, platform) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), platform = VALUES(platform), updated_at = CURRENT_TIMESTAMP`,
    [userId, token, platform],
  );
}

async function remove(userId, token, connection = db) {
  const [result] = await connection.execute('DELETE FROM push_tokens WHERE user_id = ? AND token = ?', [userId, token]);
  return result.affectedRows;
}

async function removeTokens(tokens, connection = db) {
  if (!tokens.length) return;
  await connection.query('DELETE FROM push_tokens WHERE token IN (?)', [tokens]);
}

/**
 * Atomically claims up to `limit` unsent notifications (safe with several
 * server instances), then returns them. Notices older than a day are marked
 * sent without pushing, so an outage never floods phones with stale alerts.
 */
async function claimPending(claim, limit, connection = db) {
  await connection.execute('UPDATE notifications SET pushed_at = UTC_TIMESTAMP() WHERE pushed_at IS NULL AND created_at < NOW() - INTERVAL 1 DAY');
  await connection.execute(
    `UPDATE notifications SET pushed_at = UTC_TIMESTAMP(), push_claim = ?
     WHERE pushed_at IS NULL ORDER BY id LIMIT ${Number(limit)}`,
    [claim],
  );
  const [rows] = await connection.execute(
    'SELECT id, user_id, manuscript_id, title, message, type FROM notifications WHERE push_claim = ? ORDER BY id',
    [claim],
  );
  return rows;
}

/** Device tokens of active accounts among `userIds`. */
async function tokensFor(userIds, connection = db) {
  if (!userIds.length) return [];
  const [rows] = await connection.query(
    `SELECT pt.user_id, pt.token FROM push_tokens AS pt
     INNER JOIN users AS u ON u.id = pt.user_id AND u.is_active = 1
     WHERE pt.user_id IN (?)`,
    [userIds],
  );
  return rows;
}

module.exports = { save, remove, removeTokens, claimPending, tokensFor };
