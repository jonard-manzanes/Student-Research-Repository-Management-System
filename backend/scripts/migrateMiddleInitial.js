require('dotenv').config({ quiet: true });
const db = require('../src/db/database');

async function migrate(connection = db) {
  const [columns] = await connection.query("SHOW COLUMNS FROM users LIKE 'middle_initial'");
  if (!columns.length) await connection.query('ALTER TABLE users ADD COLUMN middle_initial VARCHAR(10) NULL AFTER first_name');
}

if (require.main === module) migrate().then(() => console.log('Middle initial migration complete.')).catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
