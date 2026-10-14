require('dotenv').config({ quiet: true });
const db = require('../src/db/database');

// Additive and idempotent. No automatic assignment/backfill from historical manuscripts.
async function migrate(connection = db) {
  await connection.query(`CREATE TABLE IF NOT EXISTS adviser_join_codes (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    adviser_id INT UNSIGNED NOT NULL,
    code_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    encrypted_code VARCHAR(255) NOT NULL,
    expires_at DATETIME NULL, revoked_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    active_adviser_id INT UNSIGNED GENERATED ALWAYS AS (IF(revoked_at IS NULL, adviser_id, NULL)) STORED,
    UNIQUE KEY one_active_code (active_adviser_id),
    FOREIGN KEY (adviser_id) REFERENCES users(id)
  ) ENGINE=InnoDB`);
  await connection.query(`CREATE TABLE IF NOT EXISTS adviser_join_requests (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    student_id INT UNSIGNED NOT NULL, adviser_id INT UNSIGNED NOT NULL,
    status ENUM('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
    reviewed_at DATETIME NULL, reviewed_by INT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    pending_student_id INT UNSIGNED GENERATED ALWAYS AS (IF(status='pending', student_id, NULL)) STORED,
    UNIQUE KEY one_pending_request (pending_student_id),
    KEY adviser_pending (adviser_id,status),
    FOREIGN KEY (student_id) REFERENCES users(id),
    FOREIGN KEY (adviser_id) REFERENCES users(id),
    FOREIGN KEY (reviewed_by) REFERENCES users(id)
  ) ENGINE=InnoDB`);
  await connection.query(`CREATE TABLE IF NOT EXISTS student_adviser_assignments (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    student_id INT UNSIGNED NOT NULL, adviser_id INT UNSIGNED NOT NULL,
    assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, ended_at DATETIME NULL,
    assigned_by INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    active_student_id INT UNSIGNED GENERATED ALWAYS AS (IF(ended_at IS NULL, student_id, NULL)) STORED,
    UNIQUE KEY one_active_assignment (active_student_id),
    KEY adviser_students (adviser_id,ended_at),
    FOREIGN KEY (student_id) REFERENCES users(id),
    FOREIGN KEY (adviser_id) REFERENCES users(id),
    FOREIGN KEY (assigned_by) REFERENCES users(id)
  ) ENGINE=InnoDB`);
  await connection.query(`CREATE TABLE IF NOT EXISTS adviser_join_rate_limits (
    user_id INT UNSIGNED PRIMARY KEY,
    attempts INT UNSIGNED NOT NULL DEFAULT 0,
    window_started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);
  await require('./migrateAssignmentNotifications')(connection);
}
if (require.main === module) migrate().then(() => console.log('Adviser assignments migration complete.'))
  .catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
