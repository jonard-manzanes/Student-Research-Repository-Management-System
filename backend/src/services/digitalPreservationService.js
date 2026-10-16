const {createHash,randomUUID}=require('node:crypto');
const db=require('../db/database');
const storage=require('./r2Service');
const model=require('../models/historicalImportModel');
const eligible=require('../models/repositoryEligibility');
const storageOptions=()=>({abortSignal:AbortSignal.timeout(60000)});
function fail(message,statusCode=409){throw Object.assign(new Error(message),{statusCode});}
const FROM=`FROM manuscript_versions v JOIN manuscripts m ON m.id=v.manuscript_id
  LEFT JOIN historical_imports h ON h.manuscript_id=m.id
  LEFT JOIN preservation_checks c ON c.version_id=v.id AND c.file_reference_sha256=SHA2(v.file_url,256)`;
const FIELDS=`v.id,v.manuscript_id,v.version_number,v.file_name,v.file_url,v.document_sha256,
  m.title,m.status AS manuscript_status,m.source_type,m.current_version,m.archived_at,
  CASE WHEN v.version_number=1 THEN h.document_sha256 ELSE NULL END AS historical_hash,
  c.baseline_sha256,c.file_size_bytes,c.checked_at,c.status AS check_status`;
async function records(connection){const [rows]=await connection.execute(`SELECT ${FIELDS} ${FROM} WHERE ${eligible} ORDER BY m.created_at DESC,m.id DESC,v.version_number DESC`);return rows;}
async function list(adminId){return model.transaction(adminId,async connection=>{
  const rows=await records(connection);
  const [backups]=await connection.execute('SELECT id,status,started_at,completed_at,file_count,size_bytes,error_message FROM preservation_backups ORDER BY started_at DESC,id DESC');
  return {records:rows.map(({file_url,document_sha256,historical_hash,baseline_sha256,...row})=>({...row,id:String(row.id),file_size_bytes:row.file_size_bytes==null?null:Number(row.file_size_bytes),integrity_status:row.check_status||'Not checked',can_archive:row.source_type==='student_submission' && row.manuscript_status==='approved' && row.version_number===row.current_version})),
    backups:backups.map(row=>({...row,file_count:Number(row.file_count),size_bytes:Number(row.size_bytes)}))};
});}
async function readFile(url){
  const object=await storage.getPdfObject(url,storageOptions());
  if(!object.Body)throw new Error('Stored PDF unavailable');
  const hash=createHash('sha256');let size=0;
  for await(const chunk of object.Body){hash.update(chunk);size+=chunk.length;}
  return {hash:hash.digest('hex'),size};
}
async function verify(adminId,id){return model.transaction(adminId,async connection=>{
  const [rows]=await connection.execute(`SELECT ${FIELDS} ${FROM} WHERE v.id=? AND ${eligible} FOR UPDATE`,[id]);
  const row=rows[0];if(!row)fail('Preservation record not found or not eligible.',404);
  let actual=null,size=null,status;
  const baseline=row.document_sha256||row.historical_hash||row.baseline_sha256;
  try{const result=await readFile(row.file_url);actual=result.hash;size=result.size;status=baseline?(baseline===actual?'Verified':'Failed'):'Baseline recorded';}
  catch{status='Unavailable';}
  await connection.execute(`INSERT INTO preservation_checks(version_id,file_reference_sha256,baseline_sha256,actual_sha256,file_size_bytes,status,checked_by)
    VALUES(?,SHA2(?,256),?,?,?,?,?) ON DUPLICATE KEY UPDATE file_reference_sha256=VALUES(file_reference_sha256),
    baseline_sha256=VALUES(baseline_sha256),actual_sha256=VALUES(actual_sha256),file_size_bytes=VALUES(file_size_bytes),
    status=VALUES(status),checked_by=VALUES(checked_by),checked_at=CURRENT_TIMESTAMP`,[id,row.file_url,baseline||actual,actual,size,status,adminId]);
  await model.audit(connection,adminId,row.manuscript_id,'preservation_integrity_checked',{version:row.version_number,status});
  return {status};
});}
async function archive(adminId,id){return model.transaction(adminId,async connection=>{
  const [rows]=await connection.execute(`SELECT ${FIELDS} ${FROM} WHERE v.id=? AND ${eligible} FOR UPDATE`,[id]);
  const row=rows[0];if(!row)fail('Preservation record not found.',404);
  if(row.source_type!=='student_submission'||row.manuscript_status!=='approved'||row.version_number!==row.current_version)fail('Only the current approved student manuscript can be archived.');
  if(row.check_status!=='Verified')fail('Verify the current PDF successfully before archiving.');
  await connection.execute("UPDATE manuscripts SET status='archived',archived_at=NOW() WHERE id=?",[row.manuscript_id]);
  await model.audit(connection,adminId,row.manuscript_id,'manuscript_archived',{version:row.version_number});
  return {status:'archived'};
});}
async function backup(adminId){
  const connection=await db.getConnection();let locked=false,id;
  try{
    // Authorization precedes any storage operation.
    const [admins]=await connection.execute("SELECT id FROM users WHERE id=? AND role IN ('admin','administrator') AND is_active=1",[adminId]);
    if(!admins.length)fail('An active administrator is required.',403);
    const [[lock]]=await connection.execute("SELECT GET_LOCK('rrms_preservation_backup',0) AS acquired");
    if(!Number(lock.acquired))fail('A preservation backup is already running.');locked=true;
    // A previous process may have stopped while holding the advisory lock.
    await connection.execute("UPDATE preservation_backups SET status='Failed',completed_at=NOW(),error_message='Backup interrupted before completion.' WHERE status='In Progress'");
    const rows=await records(connection);if(!rows.length)fail('No eligible repository PDFs to back up.');
    id=randomUUID();
    await connection.execute("INSERT INTO preservation_backups(id,status,started_by) VALUES(?,'In Progress',?)",[id,adminId]);
    const manifest=[];let total=0;
    for(const row of rows){
      const object=await storage.getPdfObject(row.file_url,storageOptions());if(!object.Body)throw new Error('PDF unavailable');
      const chunks=[];for await(const chunk of object.Body)chunks.push(Buffer.from(chunk));
      const buffer=Buffer.concat(chunks);const hash=createHash('sha256').update(buffer).digest('hex');
      const expected=row.document_sha256||row.historical_hash||row.baseline_sha256;
      if(expected&&expected!==hash)throw new Error('PDF integrity mismatch');
      const key=`preservation-backups/${id}/versions/${row.id}.pdf`;
      await storage.uploadObject(buffer,key,'application/pdf',storageOptions());
      const copy=await storage.getObjectByKey(key,storageOptions());const digest=createHash('sha256');let size=0;
      if(!copy.Body)throw new Error('Backup copy unavailable');
      for await(const chunk of copy.Body){digest.update(chunk);size+=chunk.length;}
      if(digest.digest('hex')!==hash||size!==buffer.length)throw new Error('Backup verification failed');
      total+=buffer.length;manifest.push({versionId:row.id,manuscriptId:row.manuscript_id,title:row.title,version:row.version_number,fileName:row.file_name,key,sha256:hash,sizeBytes:buffer.length});
      await connection.execute('UPDATE preservation_backups SET file_count=?,size_bytes=? WHERE id=?',[manifest.length,total,id]);
    }
    const manifestKey=`preservation-backups/${id}/manifest.json`;
    await storage.uploadObject(Buffer.from(JSON.stringify({id,createdAt:new Date().toISOString(),scope:'Eligible repository PDF versions; excludes database, evidence and other files',files:manifest})),manifestKey,'application/json',storageOptions());
    await connection.execute("UPDATE preservation_backups SET status='Completed',completed_at=NOW(),manifest_key=? WHERE id=?",[manifestKey,id]);
    await model.audit(connection,adminId,null,'preservation_backup_completed',{id,fileCount:manifest.length,sizeBytes:total});
    return {id};
  }catch(error){
    if(id)await connection.execute("UPDATE preservation_backups SET status='Failed',completed_at=NOW(),error_message='Backup failed; partial copies may exist.' WHERE id=?",[id]);
    if(!error.statusCode)fail('The PDF backup failed. Check file storage availability and integrity.',502);
    throw error;
  }finally{try{if(locked)await connection.execute("SELECT RELEASE_LOCK('rrms_preservation_backup')");}finally{connection.release();}}
}
module.exports={list,verify,archive,backup,readFile};
