require('dotenv').config({quiet:true});
const db = require('../src/db/database');
async function migrate(connection=db) {
  const [columns] = await connection.query("SHOW COLUMNS FROM manuscripts LIKE 'research_domain'");
  if (!columns.length) await connection.query('ALTER TABLE manuscripts ADD COLUMN research_domain VARCHAR(150) NULL');
  const [indexes] = await connection.query("SHOW INDEX FROM activity_logs WHERE Key_name='repository_usage'");
  if (!indexes.length) await connection.query('ALTER TABLE activity_logs ADD INDEX repository_usage(manuscript_id,user_id,action,created_at)');
}
if (require.main===module) migrate().then(()=>console.log('Analytics migration complete.')).catch(error=>{console.error(error.code||error.message);process.exitCode=1;}).finally(()=>db.end());
module.exports = migrate;
