require('dotenv').config({ quiet: true });
const db = require('../src/db/database');
// Additive and repeatable; existing accounts retain approved access.
async function migrate(connection = db) {
  const definitions = {
    account_status: "ENUM('pending','approved','rejected') NOT NULL DEFAULT 'approved'",
    approved_by: 'INT UNSIGNED NULL', approved_at: 'DATETIME NULL', rejection_reason: 'VARCHAR(1000) NULL',
  };
  for (const [column, definition] of Object.entries(definitions)) {
    const [rows] = await connection.query('SHOW COLUMNS FROM users LIKE ?', [column]);
    if (!rows.length) await connection.query('ALTER TABLE users ADD COLUMN ' + column + ' ' + definition);
  }
  // Department Heads no longer require account approval; preserve email verification and activation gates.
  await connection.query("UPDATE users SET account_status='approved' WHERE role='department_head' AND account_status='pending'");
  const [keys] = await connection.query("SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='approved_by' AND REFERENCED_TABLE_NAME='users'");
  if (!keys.length) await connection.query('ALTER TABLE users ADD CONSTRAINT fk_users_approved_by FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL');
}
if (require.main === module) migrate().then(() => console.log('Adviser account migration complete.')).catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
