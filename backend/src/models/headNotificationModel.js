const FROM="FROM notifications n LEFT JOIN manuscripts m ON m.id=n.manuscript_id LEFT JOIN users student ON student.id=m.student_id";
function scope(head){return {sql:"n.user_id=? AND (n.manuscript_id IS NULL OR (student.department_id=? AND m.status<>'draft'))",values:[head.id,head.department_id]};}
async function unread(head,connection){
  const condition=scope(head);
  const [rows]=await connection.execute("SELECT COUNT(*) AS count "+FROM+" WHERE "+condition.sql+" AND n.is_read=0",condition.values);
  return Number(rows[0].count);
}
async function list(head,options,connection){
  const condition=scope(head);
  let sql=condition.sql;
  if(options.state!=="all")sql+=" AND n.is_read="+(options.state==="unread"?"0":"1");
  const [counts]=await connection.execute("SELECT COUNT(*) AS total "+FROM+" WHERE "+sql,condition.values);
  const total=Number(counts[0].total),page=Math.min(options.page,Math.max(1,Math.ceil(total/options.pageSize)));
  const [items]=await connection.execute("SELECT n.id,CONCAT('notification-',n.id) AS event_id,n.manuscript_id,n.title,n.message AS description,n.type,n.is_read,n.created_at "+
    FROM+" WHERE "+sql+" ORDER BY n.created_at DESC,n.id DESC LIMIT "+options.pageSize+" OFFSET "+((page-1)*options.pageSize),condition.values);
  return {items,pagination:{page,pageSize:options.pageSize,total,totalPages:Math.ceil(total/options.pageSize)},unreadCount:await unread(head,connection)};
}
async function mark(head,id,connection){
  const condition=scope(head);
  if(id){
    const [rows]=await connection.execute("SELECT n.id "+FROM+" WHERE n.id=? AND "+condition.sql,[id,...condition.values]);
    if(!rows.length){const error=new Error("Notification not found.");error.statusCode=404;throw error;}
  }
  const [result]=await connection.execute("UPDATE notifications n LEFT JOIN manuscripts m ON m.id=n.manuscript_id LEFT JOIN users student ON student.id=m.student_id "+
    "SET n.is_read=1 WHERE "+condition.sql+(id?" AND n.id=?":"")+" AND n.is_read=0",id?[...condition.values,id]:condition.values);
  return {updated:result.affectedRows,unreadCount:await unread(head,connection)};
}
module.exports={list,unread,mark};
