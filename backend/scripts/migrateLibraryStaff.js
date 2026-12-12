require('dotenv').config({ quiet: true });
const db = require('../src/db/database');

async function migrate(connection = db) {
  await connection.query("ALTER TABLE users MODIFY role ENUM('student','adviser','department_head','admin','administrator','library_staff') NOT NULL DEFAULT 'student'");
}

if (require.main === module) {
  migrate().then(() => console.log('Library staff role migration complete.')).catch(error => {
    console.error(error.code || error.message);
    process.exitCode = 1;
  }).finally(() => db.end());
}

module.exports = migrate;
