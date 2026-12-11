require('dotenv').config({ quiet: true });
const db = require('../src/db/database');

async function migrate(connection = db) {
  await connection.query(`CREATE TABLE IF NOT EXISTS manuscript_members (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    manuscript_id INT UNSIGNED NOT NULL,
    student_id INT UNSIGNED NULL,
    is_lead TINYINT(1) NOT NULL DEFAULT 0,
    author_name VARCHAR(255) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY manuscript_member_unique (manuscript_id, student_id),
    CONSTRAINT manuscript_members_ibfk_1 FOREIGN KEY (manuscript_id) REFERENCES manuscripts(id) ON DELETE CASCADE,
    CONSTRAINT manuscript_members_ibfk_2 FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`);

  const [columns] = await connection.query('SHOW COLUMNS FROM manuscript_members');
  if (!columns.some(column => column.Field === 'author_name')) {
    await connection.query('ALTER TABLE manuscript_members ADD author_name VARCHAR(255) NULL AFTER is_lead');
  }
  if (columns.some(column => column.Field === 'student_id' && column.Null === 'NO')) {
    const [fkRows] = await connection.query(
      `SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'manuscript_members'
       AND COLUMN_NAME = 'student_id' AND REFERENCED_TABLE_NAME IS NOT NULL`,
    );
    for (const row of fkRows) await connection.query(`ALTER TABLE manuscript_members DROP FOREIGN KEY \`${row.CONSTRAINT_NAME}\``);
    await connection.query('ALTER TABLE manuscript_members MODIFY student_id INT UNSIGNED NULL');
    await connection.query('ALTER TABLE manuscript_members ADD CONSTRAINT manuscript_members_student_fk FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE');
  }
}

if (require.main === module) {
  migrate().then(() => console.log('Manuscript author migration complete.'))
    .catch(error => { console.error(error.code || error.message); process.exitCode = 1; })
    .finally(() => db.end());
}
module.exports = migrate;
