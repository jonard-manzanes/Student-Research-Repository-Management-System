require('dotenv').config({ quiet: true });
const db = require('../src/db/database');

async function migrate(connection = db) {
  const [columns] = await connection.query("SHOW COLUMNS FROM users LIKE 'student_number'");
  if (!columns.length) await connection.query('ALTER TABLE users ADD COLUMN student_number VARCHAR(50) NULL');
}
if (require.main === module) migrate().then(() => console.log('Student number migration complete.')).catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
