const { readSnapshot } = require('./studentManuscriptModel');

async function list(adminId, snapshot = readSnapshot) {
  return snapshot(async connection => {
    const [admins] = await connection.execute("SELECT id FROM users WHERE id=? AND role IN ('admin','administrator') AND is_active=1", [adminId]);
    if (!admins.length) throw Object.assign(new Error('An active administrator account is required.'), { statusCode:403 });
    const [rows] = await connection.execute(`SELECT l.id,l.created_at AS timestamp,l.user_id AS userId,
      COALESCE(CONCAT(u.first_name,' ',u.last_name),'System / unavailable account') AS userName,
      CASE WHEN u.role='admin' THEN 'administrator' ELSE COALESCE(u.role,'system') END AS role,
      l.action,l.manuscript_id AS targetId,m.title AS targetLabel,l.description AS details
      FROM activity_logs l LEFT JOIN users u ON u.id=l.user_id
      LEFT JOIN manuscripts m ON m.id=l.manuscript_id ORDER BY l.created_at DESC,l.id DESC`);
    return { logs: rows.map(row => ({ ...row, id:String(row.id), userId:row.userId == null ? null : String(row.userId),
      targetId:row.targetId == null ? null : String(row.targetId),
      targetLabel:row.targetLabel || (row.targetId == null ? 'No target recorded' : `Manuscript ${row.targetId}`),
      details:row.details || '', result:null })) };
  });
}
module.exports = { list };
