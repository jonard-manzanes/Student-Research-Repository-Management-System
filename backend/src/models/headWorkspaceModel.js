const db = require("../db/database");
const FROM = "FROM manuscripts m INNER JOIN users student ON student.id=m.student_id " +
 "LEFT JOIN programs program ON program.id=student.program_id LEFT JOIN departments department ON department.id=student.department_id " +
 "LEFT JOIN users adviser ON adviser.id=m.adviser_id";
const REPOSITORY = require("./repositoryEligibility");
const YEAR = "YEAR(COALESCE(m.approved_at,m.archived_at,m.submitted_at))";
function failure(message,statusCode) { const error=new Error(message);error.statusCode=statusCode;throw error; }
async function context(headId, connection=db, lock=false) {
  const [rows]=await connection.execute("SELECT id,department_id FROM users WHERE id=? AND role='department_head' AND is_active=1 "+(lock?"FOR SHARE":""),[headId]);
  if (!rows[0]?.department_id) failure("An active department head with an assigned department is required.",403);
  const [departments]=await connection.execute("SELECT name FROM departments WHERE id=?",[rows[0].department_id]);
  if(!departments[0])failure("An assigned department is required.",403);
  return {...rows[0],department_name:departments[0].name};
}

function where(departmentId, options={}, repository=false) {
  let sql="student.department_id=? AND m.status<>'draft'";
  const values=[departmentId];
  if(repository) sql+=" AND "+REPOSITORY;
  if(options.status && options.status!=="all"){sql+=" AND m.status=?";values.push(options.status);}
  if(options.programId){sql+=" AND student.program_id=?";values.push(options.programId);}
  if(options.academicYear){sql+=" AND m.academic_year=?";values.push(options.academicYear);}
  if(options.from){sql+=" AND m.submitted_at>=?";values.push(options.from);}
  if(options.to){sql+=" AND m.submitted_at<DATE_ADD(?, INTERVAL 1 DAY)";values.push(options.to);}
  if(options.year){sql+=" AND "+YEAR+"=?";values.push(options.year);}
  if(options.search){
    const pattern="%"+options.search.replace(/[!%_]/g, character=>"!"+character)+"%";
    sql+=" AND (m.title LIKE ? ESCAPE '!'";
    values.push(pattern);
    if(repository){
      sql+=" OR m.keywords LIKE ? ESCAPE '!' OR CONCAT(student.first_name,' ',student.last_name) LIKE ? ESCAPE '!' " +
        "OR EXISTS (SELECT 1 FROM manuscript_members mm INNER JOIN users member ON member.id=mm.student_id " +
        "WHERE mm.manuscript_id=m.id AND CONCAT(member.first_name,' ',member.last_name) LIKE ? ESCAPE '!')";
      values.push(pattern,pattern,pattern);
    }
    sql+=")";
  }
  return {sql,values};
}
async function checkProgram(departmentId, options,connection){
  if(!options.programId)return;
  const [rows]=await connection.execute("SELECT id FROM programs WHERE id=? AND department_id=?",[options.programId,departmentId]);
  if(!rows.length)failure("The program does not belong to your department.",400);
}
async function options(departmentId,connection,repository=false) {
  const [programs]=await connection.execute("SELECT id,name FROM programs WHERE department_id=? ORDER BY name,id",[departmentId]);
  const scope=where(departmentId,{},repository);
  const [rows]=await connection.execute("SELECT DISTINCT m.status,m.academic_year,"+YEAR+" AS research_year "+FROM+" WHERE "+scope.sql,scope.values);
  return {programs,statuses:[...new Set(rows.map(row=>row.status))].sort(),
    academicYears:[...new Set(rows.map(row=>row.academic_year).filter(Boolean))].sort().reverse(),
    years:[...new Set(rows.map(row=>row.research_year).filter(Boolean))].sort((a,b)=>b-a)};
}
async function members(items,connection){
  if(!items.length)return items;
  const ids=items.map(item=>item.id);
  const [rows]=await connection.execute("SELECT mm.manuscript_id,u.id,u.first_name,u.last_name,mm.is_lead FROM manuscript_members mm INNER JOIN users u ON u.id=mm.student_id " +
    "WHERE mm.manuscript_id IN ("+ids.map(()=>"?").join(",")+") ORDER BY mm.is_lead DESC,mm.id ASC",ids);
  return items.map(item=>{
    const authors=rows.filter(row=>row.manuscript_id===item.id).map(({manuscript_id,...member})=>member);
    if(!authors.some(author=>author.id===item.student_id))authors.unshift({id:item.student_id,first_name:item.student_first_name,last_name:item.student_last_name,is_lead:1});
    const {student_first_name,student_last_name,...record}=item;
    return {...record,members:authors};
  });
}
async function list(head, options,connection,repository=false) {
  await checkProgram(head.department_id,options,connection);
  const scope=where(head.department_id,options,repository);
  const [counts]=await connection.execute("SELECT COUNT(*) AS total "+FROM+" WHERE "+scope.sql,scope.values);
  const total=Number(counts[0].total),page=Math.min(options.page,Math.max(1,Math.ceil(total/options.pageSize)));
  const [rows]=await connection.execute("SELECT m.*,student.first_name AS student_first_name,student.last_name AS student_last_name, " +
    "student.department_id,student.program_id,program.name AS program_name,department.name AS department_name, " +
    "CONCAT(adviser.first_name,' ',adviser.last_name) AS adviser_name,version.file_name,"+YEAR+" AS research_year "+FROM+
    " LEFT JOIN manuscript_versions version ON version.manuscript_id=m.id AND version.version_number=m.current_version WHERE "+scope.sql+
    " ORDER BY m.updated_at DESC,m.id DESC LIMIT "+options.pageSize+" OFFSET "+((page-1)*options.pageSize),scope.values);
  const [jobs]=await connection.execute(`SELECT v.manuscript_id FROM manuscript_approval_jobs j
    JOIN manuscript_versions v ON v.id=j.manuscript_version_id JOIN manuscripts m ON m.id=v.manuscript_id
    WHERE j.head_id=? AND j.status IN ('queued','processing') AND v.version_number=m.current_version`,[head.id]);
  const processing=new Set(jobs.map(job=>job.manuscript_id));
  const items=(await members(rows,connection)).map(item=>({...item,approval_processing:processing.has(item.id),permissions:{canEditDraft:false,canReview:!processing.has(item.id) && item.department_head_id===head.id && item.status==="under_department_head_review"}}));
  return {items,pagination:{page,pageSize:options.pageSize,total,totalPages:Math.ceil(total/options.pageSize)},filters:await exports.options(head.department_id,connection,repository)};
}
async function manuscript(head,id,connection,repository=false,lock=false){
  if(lock){
    const [locked]=await connection.execute("SELECT m.* FROM manuscripts m WHERE m.id=? AND m.status<>'draft' AND EXISTS (SELECT 1 FROM users student WHERE student.id=m.student_id AND student.department_id=?) FOR UPDATE",[id,head.department_id]);
    if(!locked[0])failure("Manuscript not found.",404);
    return locked[0];
  }
  const scope=where(head.department_id,{},repository);
  const [rows]=await connection.execute("SELECT m.*,student.first_name AS student_first_name,student.last_name AS student_last_name "+FROM+" WHERE m.id=? AND "+scope.sql+(lock?" FOR UPDATE":""),[id,...scope.values]);
  if(!rows[0])failure("Manuscript not found.",404);
  return rows[0];
}
async function summary(head,options,connection){
  const scope=where(head.department_id,options);
  const [rows]=await connection.execute("SELECT COUNT(*) AS totalManuscripts, " +
    "COALESCE(SUM(m.status NOT IN ('approved','archived','rejected')),0) AS activeManuscripts, " +
    "COALESCE(SUM(m.status='under_department_head_review'),0) AS pendingFinalReviews, " +
    "COALESCE(SUM(m.status='approved'),0) AS approvedManuscripts,COALESCE(SUM(m.status='archived'),0) AS archivedManuscripts, " +
    "COALESCE(SUM(m.status IN ('revision_required','department_head_revision_required')),0) AS revisionRequests "+FROM+" WHERE "+scope.sql,scope.values);
  return Object.fromEntries(Object.entries(rows[0]).map(([key,value])=>[key,Number(value)]));
}
async function workload(head,options,connection){
  const scope=where(head.department_id,options);
  const [rows]=await connection.execute("SELECT a.id,CONCAT(a.first_name,' ',a.last_name) AS name,COUNT(scoped.id) AS totalManuscripts, " +
    "COALESCE(assignments.assignedStudents,0) AS assignedStudents, " +
    "COALESCE(SUM(scoped.status='under_adviser_review'),0) AS pendingReviews, " +
    "DATE_FORMAT(MIN(CASE WHEN scoped.status='under_adviser_review' THEN scoped.submitted_at END),'%Y-%m-%d') AS oldestPendingReviewAt, " +
    "COALESCE(SUM(scoped.status='revision_required'),0) AS revisionRequests " +
    "FROM users a LEFT JOIN (SELECT m.id,m.adviser_id,m.status,m.submitted_at "+FROM+" WHERE "+scope.sql+") scoped ON scoped.adviser_id=a.id " +
    "LEFT JOIN (SELECT adviser_id,COUNT(*) AS assignedStudents FROM student_adviser_assignments WHERE ended_at IS NULL GROUP BY adviser_id) assignments ON assignments.adviser_id=a.id " +
    "WHERE a.department_id=? AND a.role='adviser' AND a.is_active=1 AND a.account_status='approved' GROUP BY a.id,a.first_name,a.last_name,assignments.assignedStudents ORDER BY pendingReviews DESC,a.id",
    [...scope.values,head.department_id]);
  return rows.map(row=>({...row,totalManuscripts:Number(row.totalManuscripts),assignedStudents:Number(row.assignedStudents),pendingReviews:Number(row.pendingReviews),revisionRequests:Number(row.revisionRequests)}));
}
async function aggregate(head,options,connection){
  await checkProgram(head.department_id,options,connection);
  const scope=where(head.department_id,options);
  async function grouped(expression,condition=""){
    const [rows]=await connection.execute("SELECT "+expression+" AS label,COUNT(*) AS count "+FROM+" WHERE "+scope.sql+condition+" GROUP BY "+expression+" ORDER BY label",scope.values);
    return rows.map(row=>({...row,count:Number(row.count)}));
  }
  const [programRows]=await connection.execute("SELECT program.id,COALESCE(program.name,'Program not recorded') AS label,COUNT(*) AS count "+FROM+" WHERE "+scope.sql+" GROUP BY program.id,program.name ORDER BY program.name,program.id",scope.values);
  const byProgram=programRows.map(row=>({...row,count:Number(row.count)}));
  const byYear=await grouped("COALESCE(CAST(YEAR(m.submitted_at) AS CHAR),'Submission year not recorded')");
  const byStatus=await grouped("m.status");
  const keywordGroups=await grouped("m.keywords");
  const submissionTrend=await grouped("DATE_FORMAT(m.submitted_at,'%Y-%m')"," AND m.submitted_at IS NOT NULL");
  const approvalTrend=await grouped("DATE_FORMAT(m.approved_at,'%Y-%m')"," AND m.approved_at IS NOT NULL");
  return {summary:await exports.summary(head,options,connection),byProgram,byYear,byStatus,keywordGroups,
    byDepartment:[{label:head.department_name,count:byStatus.reduce((sum,row)=>sum+row.count,0)}],
    submissionTrend,approvalTrend,adviserWorkload:await exports.workload(head,options,connection),filters:await exports.options(head.department_id,connection)};
}
async function activity(head,connection){
  const scope=where(head.department_id);
  const [rows]=await connection.execute("SELECT CONCAT('activity-',log.id) AS event_id,m.id AS manuscript_id,m.title,COALESCE(log.description,log.action) AS description,log.created_at,NULL AS is_read " +
    "FROM activity_logs log INNER JOIN manuscripts m ON m.id=log.manuscript_id INNER JOIN users student ON student.id=m.student_id WHERE "+scope.sql+" ORDER BY log.created_at DESC,log.id DESC LIMIT 8",scope.values);
  return rows;
}
async function pdf(head,id,versionId,connection,repository=false){
  await exports.manuscript(head,id,connection,repository);
  const [rows]=await connection.execute("SELECT v.id,v.version_number,v.document_sha256,v.file_name,v.file_url FROM manuscript_versions v INNER JOIN manuscripts m ON m.id=v.manuscript_id WHERE m.id=? AND "+(versionId?"v.id=?":"v.version_number=m.current_version"),versionId?[id,versionId]:[id]);
  if(!rows[0])failure("The manuscript PDF is not available.",404);
  return rows[0];
}
exports.context=context;exports.where=where;exports.options=options;exports.list=list;exports.manuscript=manuscript;
exports.summary=summary;exports.workload=workload;exports.aggregate=aggregate;exports.activity=activity;exports.pdf=pdf;exports.failure=failure;
