const model=require("../models/headWorkspaceModel");
const studentModel=require("../models/studentManuscriptModel");
const notifications=require("../models/headNotificationModel");
const review=require("../models/headReviewModel");
async function snapshot(headId,operation){
  return studentModel.readSnapshot(async connection=>{
    const head=await model.context(headId,connection);
    return operation(head,connection);
  });
}
function keywords(value){
  if(!value)return [];
  try {const parsed=JSON.parse(value);if(Array.isArray(parsed))return [...new Set(parsed.filter(item=>typeof item==="string").map(item=>item.trim()).filter(Boolean))];}
  catch {}
  return [...new Set(value.split(",").map(item=>item.trim()).filter(Boolean))];
}
function presentAnalytics(data){
  const counts=new Map();
  for(const group of data.keywordGroups)for(const keyword of keywords(group.label))counts.set(keyword,(counts.get(keyword)||0)+group.count);
  const {keywordGroups,...result}=data;
  return {...result,byKeyword:[...counts].map(([label,count])=>({label,count})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label)),
    missingMetrics:["Research domains are available in Department Analytics, outside this report.","Public publication authorization, visibility and publication dates are not recorded.","Adviser capacity and time spent reviewing are not recorded."]};
}
// Adds has_photo and online to dashboard workload rows; reports keep the plain workload shape.
async function advisersWithPresence(rows,connection){
  if(!rows.length)return rows;
  const [photos]=await connection.execute("SELECT id FROM users WHERE profile_photo_key IS NOT NULL AND id IN ("+rows.map(()=>"?").join(",")+")",rows.map(row=>row.id));
  const withPhoto=new Set(photos.map(row=>Number(row.id)));
  const assignments=require("../models/adviserAssignmentModel");
  return Promise.all(rows.map(async row=>({...row,has_photo:withPhoto.has(Number(row.id)),online:await assignments.online(row.id,connection)})));
}
// Only active, approved advisers in the head's own department.
async function adviserPhoto(headId,adviserId){
  await snapshot(headId,async(head,connection)=>{
    const [rows]=await connection.execute("SELECT id FROM users WHERE id=? AND role='adviser' AND department_id=? AND is_active=1 AND account_status='approved'",[adviserId,head.department_id]);
    if(!rows.length)throw Object.assign(new Error("Profile photo not found."),{statusCode:404});
  });
  return require("./profilePhotoService").read(adviserId);
}
function list(headId,options,repository=false){return snapshot(headId,(head,connection)=>model.list(head,options,connection,repository));}
function profile(headId){return snapshot(headId,async(head,connection)=>{
  const [rows]=await connection.execute("SELECT id,first_name,last_name,email,role FROM users WHERE id=?",[head.id]);
  return {...rows[0],department_id:head.department_id,department_name:head.department_name};
});}
function dashboard(headId){return snapshot(headId,async(head,connection)=>{
  const summary=await model.summary(head,{},connection);
  const attention=(await model.list(head,{status:"under_department_head_review",page:1,pageSize:5},connection)).items;
  const revisions=(await model.list(head,{status:"department_head_revision_required",page:1,pageSize:5},connection)).items;
  const workload=await advisersWithPresence(await model.workload(head,{},connection),connection);
  return {department:{id:head.department_id,name:head.department_name},summary,adviserWorkload:workload,attention:[...attention,...revisions],
    activity:await model.activity(head,connection),unreadCount:await notifications.unread(head,connection)};
});}
function detail(headId,id,repository=false){return snapshot(headId,async(head,connection)=>{
  const record=await model.manuscript(head,id,connection,repository);
  const result=await studentModel.detail(record.student_id,id,connection,{includeUploaders:true,storedMemberOrder:true});
  if(!result.members.some(member=>member.id===record.student_id))result.members.unshift({id:record.student_id,first_name:record.student_first_name,last_name:record.student_last_name,is_lead:1});
  const [reports]=await connection.execute("SELECT report.id,report.manuscript_version_id,report.similarity_percentage,report.status,report.generated_at,report.created_at "+
    "FROM similarity_reports report INNER JOIN manuscript_versions v ON v.id=report.manuscript_version_id WHERE v.manuscript_id=? ORDER BY COALESCE(report.generated_at,report.created_at) DESC,report.id DESC",[id]);
  const revisionContext = !repository ? await require('./revisionDeadlineService').active(head.id, 'department_head', id, connection) : null;
  const [jobs]=await connection.execute(`SELECT j.id FROM manuscript_approval_jobs j JOIN manuscript_versions v ON v.id=j.manuscript_version_id
    WHERE v.manuscript_id=? AND v.version_number=? AND j.status IN ('queued','processing')`,[id,record.current_version]);
  return {...result,activeRevision:revisionContext?.revision ?? null,academic_year:record.academic_year,research_type:record.research_type,department_head_id:record.department_head_id,
    approval_processing:jobs.length>0,similarityReports:reports,permissions:{canEditDraft:false,canReview:!repository && !jobs.length && await review.canReview(head,record,connection)},
    repositoryAccess:repository?"Institutional":null,publicationStatus:null};
});}
function pdf(headId,id,versionId,repository=false){return snapshot(headId,(head,connection)=>model.pdf(head,id,versionId,connection,repository));}
function analytics(headId,options){return snapshot(headId,async(head,connection)=>({
  department:{id:head.department_id,name:head.department_name},...presentAnalytics(await model.aggregate(head,options,connection)),
  ...await require('../models/headAnalyticsModel').analytics(head,options,connection),
  missingMetrics:[],
}));}
function setDomain(headId,id,domain){return snapshot(headId,async(head,connection)=>{
  await model.manuscript(head,id,connection,false,true);
  await connection.execute('UPDATE manuscripts SET research_domain=?,updated_at=updated_at WHERE id=?',[domain||null,id]);
  return {id,research_domain:domain||null};
});}
function report(headId,options){return snapshot(headId,async(head,connection)=>{
  const data=presentAnalytics(await model.aggregate(head,options,connection));
  const scope=model.where(head.department_id,options);
  const [approvedByProgram]=await connection.execute("SELECT program.id,COALESCE(program.name,'Program not recorded') AS label,COUNT(*) AS count "+
    "FROM manuscripts m INNER JOIN users student ON student.id=m.student_id LEFT JOIN programs program ON program.id=student.program_id AND program.department_id=? "+
    "WHERE "+scope.sql+" AND m.status IN ('approved','archived') GROUP BY program.id,program.name ORDER BY label,program.id",[head.department_id,...scope.values]);
  return {department:{id:head.department_id,name:head.department_name},...data,
    ...await require('../models/headAnalyticsModel').analytics(head,options,connection),
    manuscripts:await require('../models/headReportModel').details(head,options,connection),
    missingMetrics:[],
    approvedByProgram:approvedByProgram.map(row=>({...row,count:Number(row.count)})),generatedAt:new Date().toISOString(),appliedFilters:options};
});}
function notificationList(headId,options){return snapshot(headId,(head,connection)=>notifications.list(head,options,connection));}
function markRead(headId,id){return snapshot(headId,(head,connection)=>notifications.mark(head,id,connection));}
module.exports={snapshot,list,profile,dashboard,adviserPhoto,detail,pdf,analytics,setDomain,report,notificationList,markRead};
