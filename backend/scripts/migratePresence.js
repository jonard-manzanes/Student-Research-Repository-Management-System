require('dotenv').config({ quiet: true });
const db = require('../src/db/database');

// Additive and idempotent. Keep legacy last_seen_at, but derive presence from sessions.
async function migrate(connection = db) {
  const [columns] = await connection.query("SHOW COLUMNS FROM users LIKE 'last_seen_at'");
  if (!columns.length) await connection.query('ALTER TABLE users ADD COLUMN last_seen_at DATETIME NULL');
  await connection.query(`CREATE TABLE IF NOT EXISTS user_presence_sessions (
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    expires_at DATETIME NOT NULL,
    last_seen_at DATETIME NOT NULL,
    revoked_at DATETIME NULL,
    KEY idx_presence_user (user_id,revoked_at,last_seen_at,expires_at),
    KEY idx_presence_expiry (expires_at),
    CONSTRAINT fk_presence_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
}
if (require.main === module) migrate().then(() => console.log('Presence migration complete.')).catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
