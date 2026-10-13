require('dotenv').config({ quiet: true });
const db = require('../src/db/database');

// Additive and idempotent: profile photos live in private R2 objects referenced by key.
async function migrate(connection = db) {
  const [key] = await connection.query("SHOW COLUMNS FROM users LIKE 'profile_photo_key'");
  if (!key.length) await connection.query('ALTER TABLE users ADD COLUMN profile_photo_key VARCHAR(255) NULL');
  const [updated] = await connection.query("SHOW COLUMNS FROM users LIKE 'profile_photo_updated_at'");
  if (!updated.length) await connection.query('ALTER TABLE users ADD COLUMN profile_photo_updated_at DATETIME NULL');
}
if (require.main === module) migrate().then(() => console.log('Profile photo migration complete.')).catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
