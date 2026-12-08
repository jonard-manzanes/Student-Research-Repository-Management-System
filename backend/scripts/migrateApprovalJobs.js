require('dotenv').config({ quiet: true });
const db = require('../src/db/database');
async function migrate(connection = db) {
  await connection.query(`CREATE TABLE IF NOT EXISTS manuscript_approval_jobs (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    manuscript_version_id INT UNSIGNED NOT NULL UNIQUE,
    head_id INT UNSIGNED NOT NULL,
    remarks TEXT NOT NULL,
    status ENUM('queued','processing','completed','failed') NOT NULL DEFAULT 'queued',
    error_message VARCHAR(1000) NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX approval_jobs_queue (status, updated_at),
    FOREIGN KEY (manuscript_version_id) REFERENCES manuscript_versions(id) ON DELETE CASCADE,
    FOREIGN KEY (head_id) REFERENCES users(id)
  ) ENGINE=InnoDB`);
}
if (require.main === module) migrate().then(() => console.log('Approval jobs migration complete.'))
  .catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
