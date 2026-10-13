require('dotenv').config({ quiet: true });
const db = require('../src/db/database');

// Additive and idempotent: last_seen_at drives the "online" indicator; it never affects is_active or sign-in.
async function migrate(connection = db) {
  const [columns] = await connection.query("SHOW COLUMNS FROM users LIKE 'last_seen_at'");
  if (!columns.length) await connection.query('ALTER TABLE users ADD COLUMN last_seen_at DATETIME NULL');
}
if (require.main === module) migrate().then(() => console.log('Presence migration complete.')).catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
