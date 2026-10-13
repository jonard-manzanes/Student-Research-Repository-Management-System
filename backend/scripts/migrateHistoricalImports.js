require('dotenv').config({ quiet: true });
const db = require('../src/db/database');
async function migrate(connection = db) {
  const [columns] = await connection.query('SHOW COLUMNS FROM manuscripts');
  const names = new Set(columns.map(column => column.Field));
  await connection.query('ALTER TABLE manuscripts MODIFY student_id INT UNSIGNED NULL');
  if (!names.has('source_type')) await connection.query("ALTER TABLE manuscripts ADD source_type ENUM('student_submission','historical_import') NOT NULL DEFAULT 'student_submission'");
  // Historical publication never sets academic status to approved.
  await connection.query("ALTER TABLE manuscripts MODIFY status ENUM('draft','submitted','under_adviser_review','revision_required','adviser_approved','under_department_head_review','department_head_revision_required','approved','archived','rejected','pending_verification','repository_verified') DEFAULT 'draft'");
  await connection.query(`CREATE TABLE IF NOT EXISTS historical_imports (
    manuscript_id INT UNSIGNED PRIMARY KEY,
    authors JSON NOT NULL, adviser_name VARCHAR(200) NOT NULL, head_name VARCHAR(200) NULL,
    research_year SMALLINT UNSIGNED NOT NULL, department_id INT NOT NULL, program_id INT NOT NULL,
    source_information TEXT NOT NULL, approval_evidence TEXT NULL, evidence_file_name VARCHAR(255) NULL,
    evidence_file_url TEXT NULL, publication_authorized BOOLEAN NOT NULL DEFAULT FALSE,
    access_level ENUM('institutional','public_metadata') NOT NULL DEFAULT 'institutional',
    imported_by INT UNSIGNED NOT NULL, imported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    verification_status ENUM('pending','verified') NOT NULL DEFAULT 'pending',
    verified_by INT UNSIGNED NULL, verified_at TIMESTAMP NULL, verification_notes TEXT NULL,
    published_at TIMESTAMP NULL, verification_id CHAR(36) NULL UNIQUE, qr_svg MEDIUMTEXT NULL,
    original_metadata JSON NOT NULL, metadata_revision INT UNSIGNED NOT NULL DEFAULT 1,
    duplicate_key CHAR(64) NOT NULL UNIQUE, document_sha256 CHAR(64) NULL UNIQUE,
    FOREIGN KEY (manuscript_id) REFERENCES manuscripts(id),
    FOREIGN KEY (department_id) REFERENCES departments(id), FOREIGN KEY (program_id) REFERENCES programs(id),
    FOREIGN KEY (imported_by) REFERENCES users(id), FOREIGN KEY (verified_by) REFERENCES users(id)
  ) ENGINE=InnoDB`);
}
if (require.main === module) migrate().then(() => console.log('Historical import migration complete.')).catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
