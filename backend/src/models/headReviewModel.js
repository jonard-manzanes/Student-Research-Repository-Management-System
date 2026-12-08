const db=require("../db/database");
const { notifyStudents } = require('./manuscriptNotificationModel');
const model=require("./headWorkspaceModel");
const verification=require("../services/manuscriptVerificationService");
async function canReview(head,manuscript,connection){
  if(manuscript.department_head_id!==head.id || manuscript.status!=="under_department_head_review")return false;
  const [rows]=await connection.execute("SELECT r.id FROM reviews r INNER JOIN manuscript_versions v ON v.id=r.manuscript_version_id "+
    "WHERE v.manuscript_id=? AND v.version_number<=? AND r.reviewer_role='adviser' AND r.reviewer_id=? AND r.decision='approved' LIMIT 1",
    [manuscript.id,manuscript.current_version,manuscript.adviser_id]);
  return rows.length>0;
}
async function apply(headId,id,input,revision,approvalJobId=null){
  const connection=await db.getConnection();
  try{
    await connection.beginTransaction();
    const head=await model.context(headId,connection,!approvalJobId);
    const manuscript=await model.manuscript(head,id,connection,false,true);
    if(manuscript.department_head_id!==head.id)model.failure("This manuscript is assigned to another department head.",403);
    const [jobs]=await connection.execute("SELECT j.id FROM manuscript_approval_jobs j JOIN manuscript_versions v ON v.id=j.manuscript_version_id WHERE v.manuscript_id=? AND j.status IN ('queued','processing')",[id]);
    if(jobs.some(job=>job.id!==approvalJobId))model.failure('Final approval is already processing in the background.',409);
    if(manuscript.status!=="under_department_head_review" || manuscript.current_version!==input.currentVersion)model.failure("This version is no longer awaiting department head review. Refresh before deciding.",409);
    if(!await exports.canReview(head,manuscript,connection))model.failure("Recorded adviser approval is required before final review.",409);
    const [versions]=await connection.execute("SELECT id FROM manuscript_versions WHERE manuscript_id=? AND version_number=?",[id,manuscript.current_version]);
    const version=versions[0];
    if(!version)model.failure("The current manuscript version is missing.",409);
    const [past]=await connection.execute("SELECT id FROM reviews WHERE manuscript_version_id=? AND reviewer_role='department_head' AND decision<>'pending' LIMIT 1",[version.id]);
    if(past.length)model.failure("This manuscript version already has a final review decision.",409);
    const decision=revision?"revision_required":"approved";
    await connection.execute("INSERT INTO reviews (manuscript_version_id,reviewer_id,reviewer_role,decision,remarks,reviewed_at) VALUES (?,?,'department_head',?,?,NOW())",
      [version.id,head.id,decision,input.remarks||null]);
    if(revision)await connection.execute("INSERT INTO revision_requests (manuscript_id,manuscript_version_id,requested_by,reviewer_role,remarks,due_date,status) VALUES (?,?,?,'department_head',?,?,'pending')",
      [id,version.id,head.id,input.remarks,input.dueDate]);
    await connection.execute("UPDATE manuscripts SET status=?,approved_at="+(revision?"approved_at":"NOW()")+",updated_at=NOW() WHERE id=?",
      [revision?"department_head_revision_required":"approved",id]);
    await connection.execute("UPDATE manuscript_versions SET status=? WHERE id=?",[decision,version.id]);
    const qrVerification = revision ? null : await verification.generateForApprovedVersion(connection, version.id);
    if(!revision)await connection.execute("UPDATE revision_requests SET status='resolved',resolved_at=NOW() WHERE manuscript_id=? AND manuscript_version_id=? AND status IN ('pending','overdue')",[id,version.id]);
    const title=revision?"Department head revision requested":"Manuscript approved";
    const approvalRemarks=input.remarks?"\n\nRemarks: "+input.remarks:"";
    const description=revision?input.remarks+"\n\nRevision due date: "+input.dueDate:"Your manuscript was approved by the department head."+approvalRemarks;
    await notifyStudents(connection,id,manuscript.student_id,title,description,revision?"revision":"review");
    // Advisers lose review access after forwarding, so final approval remarks reach them by notification.
    if(!revision&&manuscript.adviser_id)await connection.execute("INSERT INTO notifications (user_id,manuscript_id,title,message,type) VALUES (?,?,?,?,?)",
      [manuscript.adviser_id,id,title,"Version "+manuscript.current_version+" of "+manuscript.title+" was approved by the department head."+approvalRemarks,"review"]);
    await connection.execute("INSERT INTO notifications (user_id,manuscript_id,title,message,type) VALUES (?,?,?,?,?)",
      [head.id,id,title,"Version "+manuscript.current_version+" of "+manuscript.title+" "+(revision?"returned for revision.":"approved."),"review"]);
    await connection.execute("INSERT INTO activity_logs (user_id,manuscript_id,action,description) VALUES (?,?,?,?)",
      [head.id,id,revision?"department_head_revision_requested":"department_head_approved",revision?input.remarks:"Approved version "+manuscript.current_version+"."]);
    if(approvalJobId)await connection.execute("UPDATE manuscript_approval_jobs SET status='completed',error_message=NULL WHERE id=?",[approvalJobId]);
    await connection.commit();
    return {manuscriptId:id,current_version:manuscript.current_version,status:revision?"department_head_revision_required":"approved",...(!revision ? {verification:qrVerification} : {})};
  }catch(error){await connection.rollback();throw error;}finally{connection.release();}
}
exports.canReview=canReview;exports.apply=apply;
