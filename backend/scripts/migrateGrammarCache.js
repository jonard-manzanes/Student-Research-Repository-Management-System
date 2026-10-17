require('dotenv').config({ quiet: true });
const db = require('../src/db/database');
async function migrate(connection = db) {
  await connection.query(`CREATE TABLE IF NOT EXISTS grammar_analysis_cache (
    cache_key CHAR(64) CHARACTER SET ascii PRIMARY KEY,
    manuscript_version_id INT UNSIGNED NOT NULL,
    pdf_sha256 CHAR(64) NULL,
    checker_version VARCHAR(100) NOT NULL,
    settings_json JSON NOT NULL,
    status VARCHAR(20) NOT NULL,
    grammar_score DECIMAL(5,2) NULL,
    result_json JSON NOT NULL,
    analyzed_at DATETIME NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY grammar_cache_version (manuscript_version_id),
    FOREIGN KEY (manuscript_version_id) REFERENCES manuscript_versions(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);
}
if (require.main === module) migrate().catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
