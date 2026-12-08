require('dotenv').config({ quiet: true });
const db = require('../src/db/database');
async function migrate(connection = db) {
  const [columns] = await connection.query("SHOW COLUMNS FROM departments LIKE 'enrollment_enforced'");
  if (!columns.length) await connection.query('ALTER TABLE departments ADD enrollment_enforced TINYINT(1) NOT NULL DEFAULT 0');
  const [notificationColumns] = await connection.query('SHOW COLUMNS FROM notifications');
  for (const name of ['enrollment_emailed_at','enrollment_email_claim_until']) {
    if (!notificationColumns.some(column => column.Field === name)) await connection.query('ALTER TABLE notifications ADD ' + name + ' DATETIME NULL');
  }
  await connection.query(`CREATE TABLE IF NOT EXISTS enrollment_batches (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, department_id INT NOT NULL,
    name VARCHAR(150) NOT NULL, academic_year VARCHAR(20) NOT NULL, semester VARCHAR(30) NOT NULL,
    start_date DATE NOT NULL, expiration_date DATE NOT NULL, uploaded_by INT UNSIGNED NOT NULL,
    uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX enrollment_batch_department(department_id),
    FOREIGN KEY(department_id) REFERENCES departments(id), FOREIGN KEY(uploaded_by) REFERENCES users(id))`);
  await connection.query(`CREATE TABLE IF NOT EXISTS enrollment_records (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, batch_id INT UNSIGNED NOT NULL,
    first_name VARCHAR(100) NOT NULL, middle_name VARCHAR(100) NULL, last_name VARCHAR(100) NOT NULL,
    email VARCHAR(254) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL,
    revoked TINYINT(1) NOT NULL DEFAULT 0, start_date DATE NULL, expiration_date DATE NULL,
    UNIQUE KEY enrollment_batch_email(batch_id,email), INDEX enrollment_email(email),
    FOREIGN KEY(batch_id) REFERENCES enrollment_batches(id))`);
  // A global student restriction overrides eligibility in every batch. Never changes account activation.
  await connection.query(`CREATE TABLE IF NOT EXISTS enrollment_student_state (
    user_id INT UNSIGNED PRIMARY KEY, restricted TINYINT(1) NOT NULL DEFAULT 0,
    notification_key VARCHAR(255) NULL, notified_status VARCHAR(30) NULL,
    FOREIGN KEY(user_id) REFERENCES users(id))`);
}
if (require.main === module) migrate().then(() => console.log('Enrollment migration complete; enforcement remains disabled until enabled per department.'))
  .catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
