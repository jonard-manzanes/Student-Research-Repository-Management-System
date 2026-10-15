require('dotenv').config({ quiet: true });
const db = require('../src/db/database');

// Additive and idempotent: device push tokens, plus per-notification push
// bookkeeping (pushed_at, push_claim). Notifications that already existed are
// marked as pushed so enabling push never re-sends old notices.
async function migrate(connection = db) {
  await connection.query(`CREATE TABLE IF NOT EXISTS push_tokens (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    token VARCHAR(255) NOT NULL,
    platform VARCHAR(16) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY push_tokens_token (token),
    KEY push_tokens_user (user_id),
    CONSTRAINT push_tokens_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
  const [columns] = await connection.query("SHOW COLUMNS FROM notifications LIKE 'pushed_at'");
  if (!columns.length) {
    await connection.query('ALTER TABLE notifications ADD COLUMN pushed_at DATETIME NULL, ADD COLUMN push_claim CHAR(36) NULL, ADD KEY notifications_push_pending (pushed_at), ADD KEY notifications_push_claim (push_claim)');
    await connection.query('UPDATE notifications SET pushed_at = UTC_TIMESTAMP() WHERE pushed_at IS NULL');
  }
}
if (require.main === module) migrate().then(() => console.log('Push notification migration complete.')).catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
