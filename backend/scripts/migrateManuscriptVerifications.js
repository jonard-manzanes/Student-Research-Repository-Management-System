require('dotenv').config({ quiet: true });
const db = require('../src/db/database');

async function migrate(connection = db) {
  await connection.query(`CREATE TABLE IF NOT EXISTS manuscript_verifications (
    manuscript_version_id INT UNSIGNED NOT NULL PRIMARY KEY,
    verification_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    verification_url TEXT NOT NULL,
    qr_svg MEDIUMTEXT NULL,
    qr_object_key VARCHAR(255) NULL,
    verified_pdf_object_key VARCHAR(255) NULL,
    placement ENUM('cover','verification_page') NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (manuscript_version_id) REFERENCES manuscript_versions(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);
  const [columns] = await connection.query('SHOW COLUMNS FROM manuscript_verifications');
  if (!columns.some(column => column.Field === 'verified_pdf_sha256')) {
    await connection.query('ALTER TABLE manuscript_verifications ADD verified_pdf_sha256 CHAR(64) CHARACTER SET ascii NULL');
  }
  if (!columns.some(column => column.Field === 'qr_svg')) {
    await connection.query('ALTER TABLE manuscript_verifications ADD qr_svg MEDIUMTEXT NULL');
  }
  // Retain legacy PDF references, while permitting standalone QR records.
  for (const [name, type] of [
    ['qr_object_key', 'VARCHAR(255)'],
    ['verified_pdf_object_key', 'VARCHAR(255)'],
    ['placement', "ENUM('cover','verification_page')"],
  ]) {
    if (columns.some(column => column.Field === name && column.Null === 'NO')) {
      await connection.query(`ALTER TABLE manuscript_verifications MODIFY ${name} ${type} NULL`);
    }
  }
}

if (require.main === module) {
  migrate().then(() => console.log('Manuscript verification migration complete.'))
    .catch(error => { console.error(error.code || error.message); process.exitCode = 1; })
    .finally(() => db.end());
}
module.exports = migrate;
