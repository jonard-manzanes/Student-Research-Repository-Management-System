require('dotenv').config({quiet:true});
const db=require('../src/db/database');
async function migrate(connection=db) {
  await connection.query(`CREATE TABLE IF NOT EXISTS preservation_checks (
    version_id INT UNSIGNED PRIMARY KEY, file_reference_sha256 CHAR(64) NOT NULL,
    baseline_sha256 CHAR(64) NULL, actual_sha256 CHAR(64) NULL, file_size_bytes BIGINT UNSIGNED NULL,
    status VARCHAR(32) NOT NULL, checked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    checked_by INT UNSIGNED NOT NULL,
    FOREIGN KEY(version_id) REFERENCES manuscript_versions(id) ON DELETE CASCADE,
    FOREIGN KEY(checked_by) REFERENCES users(id)
  ) ENGINE=InnoDB`);
  await connection.query(`CREATE TABLE IF NOT EXISTS preservation_backups (
    id CHAR(36) PRIMARY KEY, status VARCHAR(24) NOT NULL, started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP NULL, file_count INT UNSIGNED NOT NULL DEFAULT 0, size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
    manifest_key VARCHAR(255) NULL, error_message VARCHAR(255) NULL, started_by INT UNSIGNED NOT NULL,
    FOREIGN KEY(started_by) REFERENCES users(id)
  ) ENGINE=InnoDB`);
}
if(require.main===module)migrate().then(()=>console.log('Digital preservation migration complete.')).catch(error=>{console.error(error.code||error.message);process.exitCode=1;}).finally(()=>db.end());
module.exports=migrate;
