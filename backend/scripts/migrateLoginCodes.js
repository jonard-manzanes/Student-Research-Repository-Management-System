require('dotenv').config({ quiet: true });
const db = require('../src/db/database');

// Additive and idempotent. Stores only hashes: the challenge token's SHA-256 and the code hashed
// together with that token, so a leaked row cannot be brute-forced back to a usable code.
// `purpose` separates mobile sign-in codes from password reset codes.
async function migrate(connection = db) {
  await connection.query(`CREATE TABLE IF NOT EXISTS login_codes (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    purpose VARCHAR(20) NOT NULL DEFAULT 'login',
    challenge_hash CHAR(64) NOT NULL,
    code_hash CHAR(64) NOT NULL,
    attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_login_code_challenge_hash (challenge_hash),
    KEY idx_login_code_user_created (user_id, created_at),
    CONSTRAINT fk_login_code_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
  const [columns] = await connection.query("SHOW COLUMNS FROM login_codes LIKE 'purpose'");
  if (!columns.length) await connection.query("ALTER TABLE login_codes ADD COLUMN purpose VARCHAR(20) NOT NULL DEFAULT 'login' AFTER user_id");
}
if (require.main === module) migrate().then(() => console.log('Login code migration complete.')).catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
