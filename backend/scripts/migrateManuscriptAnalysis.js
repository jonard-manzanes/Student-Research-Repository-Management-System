require('dotenv').config({ quiet: true });
const db = require('../src/db/database');
async function migrate(connection = db) {
  await connection.query(`CREATE TABLE IF NOT EXISTS manuscript_analyses (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    manuscript_version_id INT UNSIGNED NOT NULL UNIQUE,
    manuscript_id INT UNSIGNED NOT NULL,
    requested_by INT UNSIGNED NULL,
    file_hash CHAR(64) NOT NULL,
    status ENUM('queued','analyzing','completed','partially_completed','failed','outdated') NOT NULL DEFAULT 'queued',
    stage VARCHAR(100) NOT NULL DEFAULT 'queued',
    total_pages INT UNSIGNED NOT NULL DEFAULT 0,
    processed_pages INT UNSIGNED NOT NULL DEFAULT 0,
    total_chapters INT UNSIGNED NOT NULL DEFAULT 0,
    completed_chapters INT UNSIGNED NOT NULL DEFAULT 0,
    content JSON NULL,
    error_message VARCHAR(1000) NULL,
    ai_model VARCHAR(100) NULL,
    prompt_version VARCHAR(40) NOT NULL DEFAULT 'manuscript-analysis-v1',
    input_tokens BIGINT UNSIGNED NOT NULL DEFAULT 0,
    output_tokens BIGINT UNSIGNED NOT NULL DEFAULT 0,
    started_at DATETIME NULL,
    completed_at DATETIME NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX manuscript_analysis_queue (status, updated_at),
    INDEX manuscript_analysis_manuscript (manuscript_id, created_at),
    FOREIGN KEY (manuscript_version_id) REFERENCES manuscript_versions(id) ON DELETE CASCADE,
    FOREIGN KEY (manuscript_id) REFERENCES manuscripts(id) ON DELETE CASCADE,
    FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB`);
}
if (require.main === module) migrate().then(() => console.log('Manuscript analysis migration complete.')).catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
