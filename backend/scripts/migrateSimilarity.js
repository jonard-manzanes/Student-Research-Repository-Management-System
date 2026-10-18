require('dotenv').config({ quiet: true });
const db = require('../src/db/database');
async function migrate(connection = db) {
  const [columns] = await connection.query('SHOW COLUMNS FROM similarity_reports');
  const names = new Set(columns.map(column => column.Field));
  const additions = {
    analysis_key: 'CHAR(64) CHARACTER SET ascii NULL', source_identity: 'CHAR(64) CHARACTER SET ascii NULL',
    pdf_sha256: 'CHAR(64) NULL', algorithm_version: 'VARCHAR(64) NULL', corpus_revision: 'CHAR(64) NULL',
    report_json: 'JSON NULL', error_message: 'VARCHAR(500) NULL', started_at: 'DATETIME NULL',
    finished_at: 'DATETIME NULL', lease_until: 'DATETIME NULL', claim_token: 'CHAR(36) NULL',
    updated_at: 'TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)',
  };
  for (const [name, type] of Object.entries(additions)) if (!names.has(name)) await connection.query(`ALTER TABLE similarity_reports ADD COLUMN ${name} ${type}`);
  await connection.query("ALTER TABLE similarity_reports MODIFY status ENUM('pending','processing','completed','failed') DEFAULT 'pending'");
  const [indexes] = await connection.query('SHOW INDEX FROM similarity_reports');
  if (!indexes.some(index => index.Key_name === 'similarity_analysis_key')) await connection.query('ALTER TABLE similarity_reports ADD UNIQUE KEY similarity_analysis_key (analysis_key)');
  if (!indexes.some(index => index.Key_name === 'similarity_queue')) await connection.query('ALTER TABLE similarity_reports ADD KEY similarity_queue (status,lease_until,id)');
  if (!indexes.some(index => index.Key_name === 'similarity_source')) await connection.query('ALTER TABLE similarity_reports ADD KEY similarity_source (manuscript_version_id,source_identity,algorithm_version,id)');
  await connection.query(`CREATE TABLE IF NOT EXISTS manuscript_text_cache (
    cache_key CHAR(64) CHARACTER SET ascii PRIMARY KEY,
    manuscript_version_id INT UNSIGNED NOT NULL,
    source_identity CHAR(64) CHARACTER SET ascii NOT NULL,
    pipeline_version VARCHAR(64) NOT NULL, pdf_sha256 CHAR(64) NOT NULL,
    prepared_blob LONGBLOB NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY text_source (manuscript_version_id,source_identity,pipeline_version),
    FOREIGN KEY (manuscript_version_id) REFERENCES manuscript_versions(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);
  await connection.query(`CREATE TABLE IF NOT EXISTS similarity_text_features (
    text_cache_key CHAR(64) CHARACTER SET ascii NOT NULL,
    algorithm_version VARCHAR(64) NOT NULL,
    terms_json JSON NOT NULL, normalized_hash CHAR(64) NOT NULL,
    feature_blob LONGBLOB NOT NULL, eligible_words INT UNSIGNED NOT NULL,
    PRIMARY KEY (text_cache_key,algorithm_version),
    FOREIGN KEY (text_cache_key) REFERENCES manuscript_text_cache(cache_key) ON DELETE CASCADE
  ) ENGINE=InnoDB`);
}
if (require.main === module) migrate().catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
