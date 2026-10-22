const workspace=require('./headWorkspaceModel');
const STAGES={submitted:'Pending adviser review',under_adviser_review:'Pending adviser review',revision_required:'Adviser revision required',
 adviser_approved:'Pending department head review',under_department_head_review:'Pending department head review',
 department_head_revision_required:'Department head revision required',approved:'Final approval complete',archived:'Final approval complete',rejected:'Review complete'};
async function details(head,options,connection) {
  const scope=workspace.where(head.department_id,options);
  const [rows]=await connection.execute(`SELECT m.id,m.title,m.student_id,m.status,DATE_FORMAT(m.submitted_at,'%Y-%m-%d') AS submitted_at,
   NULLIF(TRIM(m.academic_year),'') AS academic_year,NULLIF(TRIM(m.research_domain),'') AS research_domain,
   YEAR(COALESCE(m.approved_at,m.archived_at,m.submitted_at)) AS research_year,
   CONCAT(student.first_name,' ',student.last_name) AS leadAuthor,CONCAT(adviser.first_name,' ',adviser.last_name) AS adviser,
   CASE WHEN program.department_id=? THEN program.name END AS program,
   (SELECT COUNT(*) FROM revision_requests rr WHERE rr.manuscript_id=m.id) AS revisionRequests,
   (SELECT r.decision FROM reviews r INNER JOIN manuscript_versions v ON v.id=r.manuscript_version_id
    WHERE v.manuscript_id=m.id AND r.decision<>'pending' ORDER BY COALESCE(r.reviewed_at,r.created_at) DESC,r.id DESC LIMIT 1) AS latestDecision,
   DATE_FORMAT(CASE WHEN m.status IN ('approved','archived') THEN COALESCE(m.approved_at,
    (SELECT MAX(r.reviewed_at) FROM reviews r INNER JOIN manuscript_versions v ON v.id=r.manuscript_version_id
     WHERE v.manuscript_id=m.id AND r.reviewer_role='department_head' AND r.decision='approved')) END,'%Y-%m-%d') AS finalApprovalDate
   FROM manuscripts m INNER JOIN users student ON student.id=m.student_id
   LEFT JOIN users adviser ON adviser.id=m.adviser_id LEFT JOIN programs program ON program.id=student.program_id
   WHERE ${scope.sql} ORDER BY m.submitted_at DESC,m.id DESC`,[head.department_id,...scope.values]);
  const [members]=await connection.execute(`SELECT mm.manuscript_id,u.id,CONCAT(u.first_name,' ',u.last_name) AS name
   FROM manuscript_members mm INNER JOIN users u ON u.id=mm.student_id
   WHERE EXISTS(SELECT 1 FROM manuscripts m INNER JOIN users student ON student.id=m.student_id WHERE m.id=mm.manuscript_id AND ${scope.sql})
   ORDER BY mm.is_lead DESC,mm.id`,scope.values);
  const authors=new Map();
  for(const member of members){if(!authors.has(member.manuscript_id))authors.set(member.manuscript_id,new Map());authors.get(member.manuscript_id).set(member.id,member.name);}
  let dates='',dateValues=[];
  if(options.from){dates+=' AND log.created_at>=?';dateValues.push(options.from);}
  if(options.to){dates+=' AND log.created_at<DATE_ADD(?,INTERVAL 1 DAY)';dateValues.push(options.to);}
  const [events]=await connection.execute(`SELECT log.manuscript_id,SUM(log.action='repository_view') AS views,SUM(log.action='repository_download') AS downloads
   FROM activity_logs log INNER JOIN manuscripts m ON m.id=log.manuscript_id INNER JOIN users student ON student.id=m.student_id
   WHERE ${scope.sql} AND log.action IN ('repository_view','repository_download') ${dates} GROUP BY log.manuscript_id`,[...scope.values,...dateValues]);
  const usage=new Map(events.map(row=>[row.manuscript_id,row]));
  return rows.map(row=>{
    const names=new Map([[row.student_id,row.leadAuthor],...(authors.get(row.id)||[])]);
    const event=usage.get(row.id);
    const {leadAuthor,student_id,...record}=row;
    return {...record,authors:[...names.values()],reviewStage:STAGES[row.status]||row.status,revisionRequests:Number(row.revisionRequests),views:Number(event?.views||0),downloads:Number(event?.downloads||0)};
  });
}
module.exports={details};
