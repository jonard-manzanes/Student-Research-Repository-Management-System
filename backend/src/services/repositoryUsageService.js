const db = require('../db/database');

async function record(userId, manuscriptId, action) {
  if(action==='repository_download') {
    await db.execute('INSERT INTO activity_logs(user_id,manuscript_id,action,description) VALUES (?,?,?,?)',
      [userId,manuscriptId,action,'Repository PDF downloaded']);
    return;
  }
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    // Serialize access for this manuscript so concurrent detail requests deduplicate.
    const [rows] = await connection.execute('SELECT id FROM manuscripts WHERE id=? FOR UPDATE',[manuscriptId]);
    if (!rows.length) { await connection.commit(); return; }
    if (action==='repository_view') {
      const [recent] = await connection.execute(`SELECT id FROM activity_logs WHERE manuscript_id=? AND user_id=?
       AND action='repository_view' AND created_at>DATE_SUB(NOW(),INTERVAL 30 MINUTE) LIMIT 1`,[manuscriptId,userId]);
      if (recent.length) { await connection.commit(); return; }
    }
    await connection.execute('INSERT INTO activity_logs(user_id,manuscript_id,action,description) VALUES (?,?,?,?)',
      [userId,manuscriptId,action,action==='repository_view'?'Repository detail viewed':'Repository PDF downloaded']);
    await connection.commit();
  } catch(error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}
function trackDownload(req,res,id) {
  if(req.method!=='GET')return;
  res.once('finish', () => {
    if (res.statusCode===200 && !res.destroyed) record(req.user.id,id,'repository_download').catch(error => console.error('Repository download tracking failed:',error.code || error.message));
  });
}
module.exports = {record,trackDownload};
