require('dotenv').config({ quiet: true });
const db = require('../src/db/database');
async function migrate(connection = db) {
  const [columns] = await connection.query("SHOW COLUMNS FROM manuscript_versions LIKE 'document_sha256'");
  if (!columns.length) {
    await connection.query('ALTER TABLE manuscript_versions ADD document_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL, ADD INDEX idx_version_document_sha256 (document_sha256)');
  }
}
if (require.main === module) migrate().then(() => console.log('Duplicate manuscript migration complete.'))
  .catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
