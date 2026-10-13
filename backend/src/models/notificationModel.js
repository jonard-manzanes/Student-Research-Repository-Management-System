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
module.exports={list,mark};
