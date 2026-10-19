require('dotenv').config({ quiet: true });
const db = require('../src/db/database');

// Additive and idempotent. The column defaults to the current time, so existing accounts and
// accounts created by admins or seed scripts count as verified; only self-registration inserts NULL.
async function migrate(connection = db) {
  const [columns] = await connection.query("SHOW COLUMNS FROM users LIKE 'email_verified_at'");
  if (!columns.length) await connection.query('ALTER TABLE users ADD COLUMN email_verified_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP');
  await connection.query(`CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_email_verification_token_hash (token_hash),
    KEY idx_email_verification_user_created (user_id, created_at),
    CONSTRAINT fk_email_verification_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
}
if (require.main === module) migrate().then(() => console.log('Email verification migration complete.')).catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
