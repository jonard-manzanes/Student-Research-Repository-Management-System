function scope(user) {
  const access = user.role === 'student'
    ? '(m.student_id=? OR EXISTS (SELECT 1 FROM manuscript_members mm WHERE mm.manuscript_id=m.id AND mm.student_id=?))'
    : "(m.adviser_id=? AND m.status<>'draft')";
  return { sql: 'n.user_id=? AND (n.manuscript_id IS NULL OR ' + access + ')', values: user.role === 'student' ? [user.id,user.id,user.id] : [user.id,user.id] };
}
const from = 'FROM notifications n LEFT JOIN manuscripts m ON m.id=n.manuscript_id';
async function list(user, options, connection) {
  const condition=scope(user), where=condition.sql+(options.state==='all'?'':' AND n.is_read='+(options.state==='read'?'1':'0'));
  const [counts]=await connection.execute('SELECT COUNT(*) AS total '+from+' WHERE '+where,condition.values);
  const [unread]=await connection.execute('SELECT COUNT(*) AS total '+from+' WHERE '+condition.sql+' AND n.is_read=0',condition.values);
  const total=Number(counts[0].total),page=Math.min(options.page,Math.max(1,Math.ceil(total/options.pageSize)));
  const [items]=await connection.execute("SELECT n.id,CONCAT('notification-',n.id) AS event_id,n.manuscript_id,n.title,n.message AS description,n.created_at,n.is_read,m.title AS manuscript_title "+from+' WHERE '+where+' ORDER BY n.created_at DESC,n.id DESC LIMIT '+options.pageSize+' OFFSET '+((page-1)*options.pageSize),condition.values);
  return {items,unreadCount:Number(unread[0].total),pagination:{page,pageSize:options.pageSize,total,totalPages:Math.ceil(total/options.pageSize)}};
}
async function mark(user,id,connection) {
  const condition=scope(user);
  if(id!==null) {
    const [rows]=await connection.execute('SELECT n.id '+from+' WHERE '+condition.sql+' AND n.id=?',[...condition.values,id]);
    if(!rows.length)throw Object.assign(new Error('Notification not found.'),{statusCode:404});
  }
  const [result]=await connection.execute('UPDATE notifications n LEFT JOIN manuscripts m ON m.id=n.manuscript_id SET n.is_read=1 WHERE '+condition.sql+' AND n.is_read=0'+(id===null?'':' AND n.id=?'),id===null?condition.values:[...condition.values,id]);
  return {updated:result.affectedRows};
}
async function claimAssignmentToast(user, connection) {
  // Serialize claims for the same recipient, including simultaneous device requests.
  await connection.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [user.id]);
  const [rows] = await connection.execute(`SELECT n.id,n.displayed_at,n.toast_claim_until,
    CONCAT(a.first_name,' ',a.last_name) AS adviser_name,d.name AS department_name
    FROM notifications n JOIN student_adviser_assignments sa ON sa.id=n.adviser_assignment_id
    JOIN users a ON a.id=sa.adviser_id LEFT JOIN departments d ON d.id=a.department_id
    WHERE n.user_id=? AND sa.student_id=? AND sa.ended_at IS NULL
    AND n.displayed_at IS NULL AND (n.toast_claim_until IS NULL OR n.toast_claim_until<=UTC_TIMESTAMP())
    LIMIT 1 FOR UPDATE`, [user.id, user.id]);
  if (!rows.length) return null;
  const claimToken = require('node:crypto').randomUUID();
  await connection.execute('UPDATE notifications SET toast_claim_token=?,toast_claim_until=UTC_TIMESTAMP()+INTERVAL 60 SECOND WHERE id=?', [claimToken, rows[0].id]);
  return { id: rows[0].id, claimToken, title: rows[0].adviser_name + ' Assigned', adviserName: rows[0].adviser_name,
    department: rows[0].department_name };
}
async function markDisplayed(user, id, claimToken, connection) {
  const [rows] = await connection.execute(`SELECT id FROM notifications
    WHERE id=? AND user_id=? AND adviser_assignment_id IS NOT NULL AND toast_claim_token=? FOR UPDATE`, [id, user.id, claimToken]);
  if (!rows.length) throw Object.assign(new Error('Notification claim not found.'), { statusCode: 404 });
  const [result] = await connection.execute(`UPDATE notifications SET displayed_at=UTC_TIMESTAMP(),toast_claim_until=NULL
    WHERE id=? AND user_id=? AND displayed_at IS NULL`, [id, user.id]);
  return { updated: result.affectedRows };
}
module.exports={list,mark,claimAssignmentToast,markDisplayed};
