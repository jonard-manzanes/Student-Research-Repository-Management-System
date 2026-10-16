require('dotenv').config({ quiet: true });
const db = require('../src/db/database');
async function migrate(connection = db) {
  await connection.query(`CREATE TABLE IF NOT EXISTS grammar_ignore_preferences (
    id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    manuscript_id INT UNSIGNED NOT NULL,
    manuscript_version_id INT UNSIGNED NULL,
    scope ENUM('term','occurrence') NOT NULL,
    term VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    rule_id VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    finding_id VARCHAR(512) NULL,
    content_hash CHAR(64) NULL,
    created_by INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY grammar_ignore_manuscript (manuscript_id),
    CONSTRAINT grammar_ignore_manuscript_fk FOREIGN KEY (manuscript_id) REFERENCES manuscripts(id) ON DELETE CASCADE,
    CONSTRAINT grammar_ignore_version_fk FOREIGN KEY (manuscript_version_id) REFERENCES manuscript_versions(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);
}
if (require.main === module) migrate().then(() => console.log('Grammar ignore preferences migration complete.')).catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
