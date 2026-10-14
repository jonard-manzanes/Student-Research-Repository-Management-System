require('dotenv').config({ quiet: true });
const db = require('../src/db/database');

async function migrate(connection = db) {
  const [columns] = await connection.query('SHOW COLUMNS FROM notifications');
  const names = new Set(columns.map(column => column.Field));
  for (const [name, definition] of [
    ['adviser_assignment_id', 'INT UNSIGNED NULL'], ['displayed_at', 'DATETIME NULL'],
    ['toast_claim_token', 'CHAR(36) NULL'], ['toast_claim_until', 'DATETIME NULL'],
  ]) {
    if (!names.has(name)) await connection.query(`ALTER TABLE notifications ADD ${name} ${definition}`);
  }
  const [indexes] = await connection.query('SHOW INDEX FROM notifications');
  if (!indexes.some(index => index.Key_name === 'one_assignment_notification')) {
    await connection.query('ALTER TABLE notifications ADD UNIQUE KEY one_assignment_notification (adviser_assignment_id)');
  }
  // Reuse the existing assignment event where possible. This runs only as a migration,
  // never on login or dashboard reads. No prior displayed state is reset.
  const [assignments] = await connection.query(`SELECT sa.id,sa.student_id,
    CONCAT(a.first_name,' ',a.last_name) AS adviser_name,d.name AS department_name
    FROM student_adviser_assignments sa JOIN users a ON a.id=sa.adviser_id
    LEFT JOIN departments d ON d.id=a.department_id
    WHERE sa.ended_at IS NULL AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.adviser_assignment_id=sa.id)`);
  for (const assignment of assignments) {
    const [legacy] = await connection.execute(`SELECT n.id FROM notifications n
      JOIN student_adviser_assignments sa ON sa.id=?
      WHERE n.user_id=? AND n.adviser_assignment_id IS NULL AND n.type='adviser_assignment'
      AND n.title IN ('Adviser request approved','Adviser assignment changed','Adviser Account Assigned')
      AND n.created_at>=sa.assigned_at AND LOCATE(?,n.message)>0 ORDER BY n.id DESC LIMIT 1`,
    [assignment.id, assignment.student_id, assignment.adviser_name]);
    if (legacy.length) await connection.execute('UPDATE notifications SET adviser_assignment_id=? WHERE id=? AND adviser_assignment_id IS NULL', [assignment.id, legacy[0].id]);
    else await connection.execute(`INSERT INTO notifications(user_id,manuscript_id,title,message,type,adviser_assignment_id)
      VALUES (?,NULL,'Adviser Account Assigned',?,'adviser_assignment',?) ON DUPLICATE KEY UPDATE id=id`,
    [assignment.student_id, [assignment.adviser_name, assignment.department_name].filter(Boolean).join(' — '), assignment.id]);
  }
}
if (require.main === module) migrate().then(() => console.log('Assignment notification migration complete.'))
  .catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = migrate;
