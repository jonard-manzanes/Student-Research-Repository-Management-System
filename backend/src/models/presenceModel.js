const db = require('../db/database');

const ONLINE_WINDOW_SECONDS = 120;
const HEARTBEAT_WRITE_SECONDS = 30;

// Session timestamps are UTC, independent of the application/MySQL local timezone.
async function heartbeat(userId, tokenHash, expiresAt, connection = db) {
  const [result] = await connection.execute(`INSERT INTO user_presence_sessions
    (token_hash,user_id,expires_at,last_seen_at)
    SELECT ?,id,?,UTC_TIMESTAMP() FROM users
    WHERE id=? AND is_active=1 AND account_status='approved'
    ON DUPLICATE KEY UPDATE last_seen_at=IF(
      user_presence_sessions.revoked_at IS NULL AND user_presence_sessions.expires_at>UTC_TIMESTAMP()
      AND user_presence_sessions.last_seen_at<=UTC_TIMESTAMP()-INTERVAL ${HEARTBEAT_WRITE_SECONDS} SECOND,
      UTC_TIMESTAMP(),user_presence_sessions.last_seen_at)`, [tokenHash, expiresAt, userId]);
  return result;
}

async function valid(userId, tokenHash, connection = db) {
  const [rows] = await connection.execute(`SELECT s.token_hash
    FROM user_presence_sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.user_id=? AND s.revoked_at IS NULL
      AND s.expires_at>UTC_TIMESTAMP() AND u.is_active=1 AND u.account_status='approved'
    LIMIT 1`, [tokenHash, userId]);
  return rows.length > 0;
}

async function offline(userId, tokenHash, expiresAt, connection = db) {
  // A tombstone also covers a legacy token logging out before its first heartbeat.
  // Concurrent/in-flight heartbeats cannot recreate or revive a revoked session.
  await connection.execute(`INSERT INTO user_presence_sessions
    (token_hash,user_id,expires_at,last_seen_at,revoked_at)
    VALUES (?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())
    ON DUPLICATE KEY UPDATE revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP())`,
  [tokenHash, userId, expiresAt]);
}

async function status(userId, connection = db) {
  const [rows] = await connection.execute(`SELECT COUNT(*) AS active_sessions
    FROM user_presence_sessions s JOIN users u ON u.id=s.user_id
    WHERE s.user_id=? AND u.is_active=1 AND u.account_status='approved'
      AND s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP()
      AND s.last_seen_at>UTC_TIMESTAMP()-INTERVAL ${ONLINE_WINDOW_SECONDS} SECOND`, [userId]);
  const activeSessions = Number(rows[0].active_sessions);
  return { online: activeSessions > 0, activeSessions };
}

async function prune(connection = db) {
  // Keep logout tombstones until after JWT expiry; cap maintenance work per pass.
  await connection.execute('DELETE FROM user_presence_sessions WHERE expires_at<UTC_TIMESTAMP()-INTERVAL 1 DAY LIMIT 500');
}

module.exports = { heartbeat, valid, offline, status, prune, ONLINE_WINDOW_SECONDS, HEARTBEAT_WRITE_SECONDS };
