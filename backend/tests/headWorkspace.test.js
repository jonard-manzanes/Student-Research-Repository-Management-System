const {test,before,after}=require("node:test");
const assert=require("node:assert/strict");
const express=require("express");
const jwt=require("jsonwebtoken");
const {Readable}=require("node:stream");
require("dotenv").config({quiet:true});
const pool=require("../src/db/database");
const database="rrms_head_test_"+require("node:crypto").randomBytes(8).toString("hex");
let connection,server,base,created=false,reads=0,proxy,workflowId,sourcePdf;
const objects=new Map();
const token=(id=6,role="department_head")=>jwt.sign({id,role,email:"head@example.invalid"},process.env.JWT_SECRET,{expiresIn:"20m"});
async function request(path,options={},identity=token()){
  const response=await fetch(base+path,{...options,headers:{...(identity?{Authorization:"Bearer "+identity}:{}),...options.headers}});
  return {response,body:await response.json()};
}
before(async()=>{
  const {PDFDocument}=require('pdf-lib'); const pdf=await PDFDocument.create();
  pdf.addPage([612,792]).drawText('Original manuscript', {x:60,y:700});
  sourcePdf=Buffer.from(await pdf.save());
  connection=await pool.getConnection();
  const definitions=[];
  for(const table of ["departments","programs","users","manuscripts","manuscript_members","manuscript_versions","reviews","revision_requests","notifications","activity_logs","similarity_reports"]){
    const [rows]=await connection.query("SHOW CREATE TABLE "+table);definitions.push(rows[0]["Create Table"]);
  }
  await connection.query("CREATE DATABASE "+database);created=true;await connection.query("USE "+database);
  for(const definition of definitions)await connection.query(definition);
  await require('../scripts/migratePresence')(connection);
  await require('../scripts/migrateAdviserAccounts')(connection);
  await require('../scripts/migrateEmailVerification')(connection);
  await require('../scripts/migrateLoginCodes')(connection);
  await require('../scripts/migrateAdviserAssignments')(connection);
  await require("../scripts/migrateDuplicateManuscripts")(connection);
  await require('../scripts/migrateAnalytics')(connection);
  await require('../scripts/migrateHistoricalImports')(connection);
  await require('../scripts/migrateApprovalJobs')(connection);
  await require('../scripts/migrateManuscriptVerifications')(connection);
  await require('../scripts/migrateManuscriptVerifications')(connection);
  process.env.PUBLIC_APP_ORIGIN='https://repository.example';
  await connection.query("INSERT INTO departments(id,name) VALUES (1,'Test Department'),(2,'Other Department')");
  await connection.query("INSERT INTO programs(id,department_id,name,code) VALUES (1,1,'Engineering','ENG'),(2,1,'Education','EDU'),(3,2,'Private Program','PRIVATE')");
  for(const [id,role,department,active] of [[1,"student",1,1],[2,"student",1,1],[3,"student",2,1],[4,"adviser",1,1],[5,"adviser",2,1],[6,"department_head",1,1],[7,"department_head",2,1],[8,"department_head",1,0],[9,"department_head",null,1],[10,"department_head",1,1]]){
    await connection.execute("INSERT INTO users(id,first_name,last_name,email,password_hash,role,is_active,department_id,program_id) VALUES (?,'Test',?,?,'unused',?,?,?,?)",
      [id,"User "+id,id+"@example.invalid",role,active,department,department===2?3:1]);
  }
  await connection.query('INSERT INTO student_adviser_assignments(student_id,adviser_id,assigned_by) VALUES (1,4,4),(2,4,4),(3,5,5)');
  const fixtures=[[101,1,4,6,"under_adviser_review","Energy 100%_study"],[102,1,4,6,"under_department_head_review","Education study"],[103,3,5,7,"under_department_head_review","Other private research"],[104,1,4,6,"draft","Private student draft"],[105,1,4,6,"approved","Approved research"],[106,1,4,6,"archived","Archived research"],[107,1,4,6,"approved","Incomplete approval evidence"]];
  for(const [id,student,adviser,head,status,title] of fixtures){
    await connection.execute("INSERT INTO manuscripts(id,student_id,adviser_id,department_head_id,title,status,current_version,submitted_at,approved_at,archived_at,academic_year,keywords,abstract) VALUES (?,?,?,?,?,?,1,?,?,?,?,?,?)",
      [id,student,adviser,head,title,status,status==="draft"?null:"2026-10-01",["approved","archived"].includes(status)?"2026-10-08":null,status==="archived"?"2026-10-09":null,"2026-2027",'["energy","methods","energy"]',"Stored abstract"]);
    await connection.execute("INSERT INTO manuscript_versions(id,manuscript_id,version_number,file_name,file_url,uploaded_by,status) VALUES (?,?,1,'file.pdf','https://storage.invalid/file.pdf',?,'submitted')",[id,id,student]);
    await connection.execute("INSERT INTO manuscript_members(manuscript_id,student_id,is_lead) VALUES (?,?,1)",[id,student]);
  }
  await connection.query("INSERT INTO manuscript_members(manuscript_id,student_id,is_lead) VALUES (105,2,0)");
  for(const id of [102,105,106])await connection.execute("INSERT INTO reviews(manuscript_version_id,reviewer_id,reviewer_role,decision,reviewed_at) VALUES (?,4,'adviser','approved',NOW())",[id]);
  for(const id of [105,106])await connection.execute("INSERT INTO reviews(manuscript_version_id,reviewer_id,reviewer_role,decision,reviewed_at) VALUES (?,6,'department_head','approved',NOW())",[id]);
  await connection.query("INSERT INTO notifications(user_id,manuscript_id,title,message,is_read) VALUES (6,102,'Unread notice','Stored message',0),(6,105,'Read notice','Stored read',1),(7,103,'Other head notice','Private',0),(6,103,'Stale private notice','Do not expose',0),(6,NULL,'Account notice','General',0)");
  proxy={execute:(...args)=>connection.execute(...args),getConnection:async()=>({execute:(...args)=>connection.execute(...args),query:(...args)=>connection.query(...args),beginTransaction:()=>connection.beginTransaction(),commit:()=>connection.commit(),rollback:()=>connection.rollback(),release(){}})};
  require.cache[require.resolve("../src/db/database")].exports=proxy;
  require.cache[require.resolve("../src/services/r2Service")]={id:require.resolve("../src/services/r2Service"),filename:require.resolve("../src/services/r2Service"),loaded:true,
    exports:{
      getPdfObject:async url=>{reads++;return{Body:Readable.from([objects.get(url)||sourcePdf])};},
      getPublicUrl:key=>'https://storage.invalid/'+key,
      uploadPdf:async(file,key)=>{const url='https://storage.invalid/'+key;objects.set(url,file.buffer);return url;},
      uploadObject:async(buffer,key)=>{objects.set('https://storage.invalid/'+key,buffer);},
      getObjectByKey:async key=>({Body:Readable.from([objects.get('https://storage.invalid/'+key)])}),
      deletePdf:async()=>{}
    }};
  process.env.JWT_SECRET="head-integration-test-secret";
  // This fixture shares one transaction connection; background analysis has separate suites.
  require('../src/services/grammarService').scheduleUpload = () => {};
  require('../src/services/similarityService').scheduleUpload = () => {};
  const app=express();app.use(express.json());
  app.get('/api/repository/verify/:code',require('../src/controllers/publicVerificationController').verify);
  app.use("/api/auth",require("../src/routes/authRoutes"));
  app.use("/api/head",require("../src/routes/headWorkspaceRoutes"));
  app.use("/api/notifications",require("../src/routes/notificationRoutes"));
  app.use("/api/public/repository",require("../src/routes/publicRepositoryRoutes"));
  app.use("/api/student/repository",require("../src/routes/studentRepositoryRoutes"));
  app.use("/api/manuscripts",require("../src/routes/manuscriptRoutes"));
  app.use("/api/adviser",require("../src/routes/adviserReviewRoutes"));
  app.use((error,req,res,next)=>res.status(500).json({success:false,message:"An internal server error occurred"}));
  server=app.listen(0,"127.0.0.1");await new Promise(resolve=>server.once("listening",resolve));base="http://127.0.0.1:"+server.address().port;
});
after(async()=>{
  if(server)await new Promise(resolve=>server.close(resolve));
  if(created&&/^rrms_head_test_[a-f0-9]{16}$/.test(database))await connection.query("DROP DATABASE "+database);
  if(connection)connection.release();await pool.end();
});
test('anonymous public catalog exposes final-approved card metadata only', async () => {
  for (const [id, access, authorized, verified] of [[9801, 'public_metadata', 1, 'verified'], [9802, 'institutional', 1, 'verified'], [9803, 'public_metadata', 0, 'verified'], [9804, 'public_metadata', 1, 'pending']]) {
    await connection.execute("INSERT INTO manuscripts(id,title,status,source_type,current_version) VALUES (?,?,'repository_verified','historical_import',1)", [id, 'Historical public test ' + id]);
    await connection.execute(`INSERT INTO historical_imports(manuscript_id,authors,adviser_name,research_year,department_id,program_id,source_information,publication_authorized,access_level,imported_by,verification_status,published_at,original_metadata,duplicate_key)
      VALUES (?,'["Historical Author"]','Recorded adviser',2001,1,1,'Archive',?,?,1,?,NOW(),'{}',?)`, [id, authorized, access, verified, String(id).padStart(64, '0')]);
  }
  const response = await request('/api/public/repository', {}, null);
  assert.equal(response.response.status, 200);
  assert.equal(response.response.headers.get('cache-control'), 'no-store');
  const items = response.body.data;
  assert(items.some(row => row.id === '105'));
  assert(items.some(row => row.id === '106'));
  assert(items.some(row => row.id === '9801' && row.historical));
  for (const id of ['9802','9803','9804']) assert(!items.some(row => row.id === id));
  for (const id of ['101','102','103','104','107']) assert(!items.some(row => row.id === id));
  for (const row of items) assert.deepEqual(Object.keys(row).sort(), ['id','title','authors','adviser','year','department','program','abstract','keywords','historical','addedAt'].sort());
  const historical = items.find(row => row.id === '9801');
  assert.equal(historical.adviser, 'Recorded adviser'); assert.deepEqual(historical.authors, ['Historical Author']);
  const submission = items.find(row => row.id === '106');
  assert(submission.authors.length >= 1 && submission.authors.every(name => typeof name === 'string' && name.trim()));
  assert.equal(typeof submission.adviser, 'string');
  const original = connection.execute;
  connection.execute = async function(sql, ...args) { if (sql.includes('COUNT(*) AS total')) throw new Error('private SQL failure'); return original.call(this, sql, ...args); };
  try {
    const failed = await request('/api/public/repository', {}, null);
    assert.equal(failed.response.status, 500);
    assert(!JSON.stringify(failed.body).includes('private SQL failure'));
  } finally {
    connection.execute = original;
    await connection.query('DELETE FROM historical_imports WHERE manuscript_id BETWEEN 9801 AND 9804');
    await connection.query('DELETE FROM manuscripts WHERE id BETWEEN 9801 AND 9804');
  }
});

test("head endpoints reject invalid roles, inactive and unassigned heads and cross-department resources",async()=>{
  for(const path of ["/dashboard","/manuscripts","/repository","/analytics","/reports","/notifications","/profile"]){
    assert.equal((await request("/api/head"+path,{},null)).response.status,401);
    for(const role of ["student","adviser","admin"])assert.equal((await request("/api/head"+path,{},token(6,role))).response.status,403);
    for(const id of [8,9,999])assert.equal((await request("/api/head"+path,{},token(id))).response.status,403);
  }
  assert.equal((await request("/api/head/manuscripts/103")).response.status,404);
  assert.equal((await request("/api/head/manuscripts/104")).response.status,404);
  assert.equal((await request("/api/head/manuscripts/102",{},token(7))).response.status,404);
  assert.equal((await request("/api/head/manuscripts?programId=3")).response.status,400);
  const before=reads;
  assert.equal((await request("/api/head/manuscripts/103/file")).response.status,404);
  assert.equal((await request("/api/head/repository/107/file")).response.status,404);
  assert.equal(reads,before);
});
test("dashboard, listing, SQL filters, members, pagination and analytics reflect only submitted department records",async()=>{
  const dashboard=(await request("/api/head/dashboard?departmentId=2")).body.data;
  assert.deepEqual(dashboard.summary,{totalManuscripts:5,activeManuscripts:2,pendingFinalReviews:1,approvedManuscripts:2,archivedManuscripts:1,revisionRequests:0});
  assert.equal(dashboard.department.id,1);
  assert.equal(dashboard.adviserWorkload[0].pendingReviews,1);
  assert.equal(dashboard.unreadCount,2);
  const listing=(await request("/api/head/manuscripts")).body.data;
  assert.equal(listing.pagination.total,5);
  assert(!listing.items.some(item=>[103,104].includes(item.id)));
  assert.equal(listing.items.find(item=>item.id===105).members.length,2);
  assert(!JSON.stringify(listing).includes("file_url"));
  assert.equal((await request("/api/head/manuscripts?search=100%25_study")).body.data.pagination.total,1);
  assert.equal((await request("/api/head/manuscripts?status=approved")).body.data.pagination.total,2);
  const first=(await request("/api/head/manuscripts?pageSize=1&page=1")).body.data;
  const second=(await request("/api/head/manuscripts?pageSize=1&page=2")).body.data;
  assert.notEqual(first.items[0].id,second.items[0].id);
  assert.equal((await request("/api/head/manuscripts?page=999&pageSize=2")).body.data.pagination.page,3);
  const analytics=(await request("/api/head/analytics")).body.data;
  assert.equal(analytics.byProgram.reduce((sum,row)=>sum+row.count,0),5);
  assert.equal(analytics.byStatus.reduce((sum,row)=>sum+row.count,0),5);
  assert.deepEqual(analytics.byDepartment,[{label:"Test Department",count:5}]);
  assert.equal(analytics.byKeyword.find(item=>item.label==="energy").count,5);
  assert.equal(analytics.approvalTrend[0].count,3);
  assert.equal((await request("/api/head/analytics?from=2026-11-01")).body.data.summary.totalManuscripts,0);
  for(const query of ["page=0","pageSize=51","status=draft","status=constructor","search="+encodeURIComponent("x".repeat(201)),"from=2026-02-30","from=2026-11-01&to=2026-10-01","academicYear=2026-2029"])
    assert.equal((await request("/api/head/manuscripts?"+query)).response.status,400,query);
});
test("repository requires completed review evidence, is private and searches member names and keywords",async()=>{
  const result=await request("/api/head/repository");
  assert.equal(result.response.headers.get("cache-control"),"private, no-store");
  assert.equal(result.body.data.pagination.total,2);
  assert.deepEqual(result.body.data.items.map(item=>item.id).sort(),[105,106]);
  assert.equal((await request("/api/head/repository?search=User%202")).body.data.pagination.total,1);
  assert.equal((await request("/api/head/repository?search=methods")).body.data.pagination.total,2);
  assert.equal((await request("/api/head/repository?year=2025")).body.data.pagination.total,0);
  assert.equal((await request("/api/head/repository?status=archived")).body.data.pagination.total,1);
  assert.equal((await request("/api/head/repository/102")).response.status,404);
  assert.equal((await request("/api/head/repository/105")).body.data.repositoryAccess,"Institutional");
  assert.equal((await request("/api/head/repository/105")).body.data.publicationStatus,null);
  const file=await fetch(base+"/api/head/repository/105/file",{headers:{Authorization:"Bearer "+token()}});
  assert.equal(file.status,200);assert.equal(await file.text(),sourcePdf.toString());
  assert.equal((await request("/api/head/manuscripts/105/file?versionId=103")).response.status,404);
});
test("notification filters, counts and idempotent read actions stay user- and department-scoped",async()=>{
  const all=(await request("/api/head/notifications")).body.data;
  assert.equal(all.pagination.total,3);assert.equal(all.unreadCount,2);
  assert.equal((await request("/api/head/notifications?state=unread")).body.data.pagination.total,2);
  assert.equal((await request("/api/head/notifications?state=read")).body.data.pagination.total,1);
  assert.equal((await request("/api/head/notifications/3/read",{method:"PATCH"})).response.status,404);
  const unread=all.items.find(item=>item.is_read===0);
  assert.equal((await request("/api/head/notifications/"+unread.id+"/read",{method:"PATCH"})).body.data.updated,1);
  assert.equal((await request("/api/head/notifications/"+unread.id+"/read",{method:"PATCH"})).body.data.updated,0);
  const marked=await request("/api/head/notifications/read-all",{method:"PATCH"});
  assert.equal(marked.body.data.unreadCount,0);
  assert.equal((await request("/api/head/notifications?state=read")).body.data.pagination.total,3);
  const [rows]=await connection.query("SELECT is_read FROM notifications WHERE (user_id=7 OR (user_id=6 AND manuscript_id=103))");
  assert(rows.every(row=>row.is_read===0));
});
test("real submission forwards to head, requests revision, returns new version directly to head and completes approval",async()=>{
  const submission=new FormData();
  for(const [key,value]of Object.entries({title:"Full workflow manuscript",abstract:"Stored workflow abstract",keywords:'["workflow"]',authorIds:"[1,2]",departmentId:"1",programId:"1",adviserId:"4"}))submission.append(key,value);
  submission.append("pdf",new Blob([sourcePdf],{type:"application/pdf"}),"original.pdf");
  const studentToken=token(1,"student"),adviserToken=token(4,"adviser");
  const created=await request("/api/manuscripts",{method:"POST",body:submission},studentToken);
  assert.equal(created.response.status,201);workflowId=created.body.data.manuscriptId;
  async function assertStudentNotices(title) {
    const [rows]=await connection.execute('SELECT user_id FROM notifications WHERE manuscript_id=? AND title=? AND user_id IN (1,2,3) ORDER BY user_id',[workflowId,title]);
    assert.deepEqual(rows.map(row=>row.user_id),[1,2],title+' reaches owner and coauthor exactly once, excluding unrelated students');
  }
  const approved=await request("/api/adviser/manuscripts/"+workflowId+"/approve",{method:"POST"},adviserToken);
  assert.equal(approved.response.status,200);
  await assertStudentNotices('Manuscript approved by adviser');
  let notifications=(await request("/api/head/notifications?state=unread")).body.data;
  assert.equal(notifications.items.filter(item=>item.manuscript_id===workflowId).length,1);
  const headDetail=(await request("/api/head/manuscripts/"+workflowId)).body.data;
  assert.equal(headDetail.permissions.canReview,true);
  const revision=await request("/api/head/manuscripts/"+workflowId+"/request-revision",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({currentVersion:1,remarks:"Clarify the final analysis",dueDate:"2099-12-01"})});
  assert.equal(revision.response.status,200);
  await assertStudentNotices('Department head revision requested');
  const requested=(await request("/api/manuscripts/"+workflowId,{},studentToken)).body.data;
  assert.equal(requested.status,"department_head_revision_required");
  assert.equal(requested.permissions.canResubmit,true);
  assert.equal(requested.revisions[0].reviewer_role,"department_head");
  const extended=await request('/api/head/manuscripts/'+workflowId+'/extend-deadline',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({revisionId:requested.permissions.revisionRequestId,currentVersion:1,dueDate:'2099-12-02'}),
  });
  assert.equal(extended.response.status,200);
  await assertStudentNotices('Revision deadline extended');
  const revised=new FormData();revised.append("revisionId",String(requested.permissions.revisionRequestId));revised.append("currentVersion","1");revised.append("response","Analysis clarified");revised.append("pdf",new Blob([sourcePdf],{type:"application/pdf"}),"revised.pdf");
  const resubmission=await request("/api/manuscripts/"+workflowId+"/revisions",{method:"POST",body:revised},studentToken);
  assert.equal(resubmission.response.status,201);
  assert.equal(resubmission.body.data.status,"under_department_head_review");
  assert(!(await request("/api/adviser/manuscripts",{},adviserToken)).body.data.some(item=>item.id===workflowId));
  const latest=(await request("/api/head/manuscripts/"+workflowId)).body.data;
  assert.equal(latest.current_version,2);assert.equal(latest.versions.length,2);
  assert.equal(latest.revisions[0].status,"resolved");assert.equal(latest.reviews.length,2);
  const json={method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({currentVersion:2})};
  const final=await request("/api/head/manuscripts/"+workflowId+"/approve",json);
  assert.equal(final.response.status,200);assert.equal(final.body.data.status,"approved");
  await assertStudentNotices('Manuscript approved');
  const coauthorNotices=(await request('/api/notifications?state=all&pageSize=50',{},token(2,'student'))).body.data.items;
  assert.ok(coauthorNotices.some(notice=>notice.manuscript_id===workflowId&&notice.title==='Manuscript approved'));
  const verification = final.body.data.verification;
  const [qrRows] = await connection.execute('SELECT q.*,v.manuscript_id,v.version_number FROM manuscript_verifications q JOIN manuscript_versions v ON v.id=q.manuscript_version_id WHERE v.manuscript_id=?', [workflowId]);
  assert.equal(qrRows.length,1);assert.equal(qrRows[0].version_number,2);
  assert.equal(qrRows[0].verification_id,verification.verification_id);
  assert.equal(qrRows[0].verification_url,'https://repository.example/verify?code='+verification.verification_id);
  assert.match(qrRows[0].qr_svg,/<svg/);assert.match(qrRows[0].verified_pdf_object_key,/^manuscripts\/approved\//);assert.match(qrRows[0].verified_pdf_sha256,/^[a-f0-9]{64}$/);
  const independent = await pool.getConnection();
  try { await independent.query('USE '+database); const [persisted]=await independent.execute('SELECT verification_id FROM manuscript_verifications WHERE manuscript_version_id=?',[verification.manuscript_version_id]);assert.equal(persisted[0].verification_id,verification.verification_id); }
  finally { await independent.query('USE '+connection.config.database);independent.release(); }
  assert.equal((await request("/api/head/manuscripts/"+workflowId+"/approve",json)).response.status,409);
  const history=(await request("/api/head/manuscripts/"+workflowId)).body.data;
  assert.equal(history.reviews.length,3);assert.equal(history.permissions.canReview,false);
  assert.equal(history.versions[0].status,"approved");assert(history.approved_at);
  assert.equal((await request("/api/head/repository?search=Full%20workflow")).body.data.pagination.total,1);
  notifications=(await request("/api/head/notifications")).body.data;
  assert.equal(notifications.items.filter(item=>item.manuscript_id===workflowId).length,4);
});
test("final review rejects other assigned heads, stale versions, invalid deadlines and missing adviser evidence",async()=>{
  const post=(id,body,identity=token())=>request("/api/head/manuscripts/"+id+"/request-revision",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)},identity);
  assert.equal((await post(102,{currentVersion:1,remarks:"Changes",dueDate:"2099-12-01"},token(10))).response.status,403);
  assert.equal((await post(102,{currentVersion:9,remarks:"Changes",dueDate:"2099-12-01"})).response.status,409);
  for(const body of [{currentVersion:1,remarks:"",dueDate:"2099-12-01"},{currentVersion:1,remarks:"Changes",dueDate:"2026-02-30"},{currentVersion:[1],remarks:"Changes",dueDate:"2099-12-01"}])assert.equal((await post(102,body)).response.status,400);
  assert.equal((await post(103,{currentVersion:1,remarks:"Changes",dueDate:"2099-12-01"})).response.status,404);
  await connection.query("UPDATE manuscripts SET status='under_department_head_review' WHERE id=107");
  assert.equal((await post(107,{currentVersion:1,remarks:"Changes",dueDate:"2099-12-01"})).response.status,409);
});
test("report aggregates and both export formats respect filters and department permission",async()=>{
  const report=(await request("/api/head/reports?academicYear=2026-2027&status=archived")).body.data;
  assert.equal(report.summary.totalManuscripts,1);assert.equal(report.approvedByProgram[0].count,1);
  const ExcelJS=require("exceljs");
  const response=await fetch(base+"/api/head/reports/export/xlsx?academicYear=2026-2027&status=archived",{headers:{Authorization:"Bearer "+token()}});
  assert.equal(response.status,200);assert(response.headers.get("content-type").includes("spreadsheetml"));
  const book=new ExcelJS.Workbook();await book.xlsx.load(Buffer.from(await response.arrayBuffer()));
  assert.equal(book.getWorksheet("Report scope").getCell("B2").value,"Test Department");
  assert(!JSON.stringify(book.model).includes("Other private research"));
  const file=await fetch(base+"/api/head/reports/export/pdf?type=program",{headers:{Authorization:"Bearer "+token()}});
  assert.equal(file.status,200);const bytes=Buffer.from(await file.arrayBuffer());assert.equal(bytes.subarray(0,5).toString(),"%PDF-");assert(bytes.includes(Buffer.from("%%EOF")));
  assert.equal((await request("/api/head/reports?type=unknown")).response.status,400);
  assert.equal((await request("/api/head/reports/export/xlsx",{},token(7,"student"))).response.status,403);
});
test("parallel approvals record one final decision and one set of student, adviser and head notifications",async()=>{
  const original=proxy.getConnection,leases=[];
  proxy.getConnection=async()=>{
    const lease=await pool.getConnection();await lease.query("USE "+database);leases.push(lease);
    return{execute:(...args)=>lease.execute(...args),query:(...args)=>lease.query(...args),beginTransaction:()=>lease.beginTransaction(),commit:()=>lease.commit(),rollback:()=>lease.rollback(),release(){}};
  };
  try{
    const options={method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({currentVersion:1,remarks:"Well-structured final manuscript."})};
    const results=await Promise.all([1,2].map(()=>request("/api/head/manuscripts/102/approve",options)));
    assert.deepEqual(results.map(result=>result.response.status).sort(),[200,409]);
    const [rows]=await connection.query("SELECT remarks,COUNT(*) AS count FROM reviews WHERE manuscript_version_id=102 AND reviewer_role='department_head' AND decision='approved' GROUP BY remarks");
    assert.equal(rows.length,1);assert.equal(rows[0].count,1);assert.equal(rows[0].remarks,"Well-structured final manuscript.");
    const [notices]=await connection.query("SELECT n.user_id,n.message FROM notifications n INNER JOIN manuscripts m ON m.id=n.manuscript_id WHERE n.manuscript_id=102 AND n.title='Manuscript approved' AND n.user_id IN (m.student_id,m.adviser_id)");
    assert.equal(notices.length,2);
    for(const notice of notices)assert.match(notice.message,/Remarks: Well-structured final manuscript\./);
    const [all]=await connection.query("SELECT COUNT(*) AS count FROM notifications WHERE manuscript_id=102 AND title='Manuscript approved'");
    assert.equal(all[0].count,3);
    const [qrRows]=await connection.execute('SELECT COUNT(*) AS count FROM manuscript_verifications WHERE manuscript_version_id=102');
    assert.equal(qrRows[0].count,1);
  }finally{proxy.getConnection=original;for(const lease of leases){await lease.query("USE "+connection.config.database);lease.release();}}
});
test("database failures during a final review roll back records and sanitize the error",async()=>{
  const review=require("../src/models/headReviewModel"),original=review.canReview;
  review.canReview=async()=>{throw new Error("private SQL credentials");};
  try{
    await connection.query("UPDATE manuscripts SET status='under_department_head_review' WHERE id=101");
    const result=await request("/api/head/manuscripts/101/approve",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({currentVersion:1})});
    assert.equal(result.response.status,500);assert(!JSON.stringify(result.body).includes("private SQL"));
    const [rows]=await connection.query("SELECT status FROM manuscripts WHERE id=101");assert.equal(rows[0].status,"under_department_head_review");
  }finally{review.canReview=original;}
});

test("actual head client services retrieve real SQL data and authenticated exact-version PDFs",async()=>{
  const fs=require("node:fs"),ts=require("../../client/node_modules/typescript");
  const originalExtension=require.extensions[".ts"],previousFetch=global.fetch,oldWindow=global.window;
  require.extensions[".ts"]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
  global.window=new EventTarget();
  global.fetch=(url,options)=>previousFetch(String(url).replace("http://localhost:5000",base),options);
  try{
    const api=require("../../client/src/services/headWorkspaceService.ts");
    const dashboard=await api.getHeadDashboard(token());
    const listing=await api.getHeadManuscripts(token(),{pageSize:50});
    assert.equal(dashboard.summary.totalManuscripts,listing.pagination.total);
    const research=await api.getHeadRepository(token(),{status:"archived"});
    assert.equal(research.items[0].id,106);
    const detail=await api.getHeadManuscript(token(),String(workflowId),false);
    assert.equal(detail.versions.length,2);
    assert.equal(detail.versions[0].uploaded_by_name,"Test User 1");
    const pdf=await api.getHeadManuscriptPdf(token(),workflowId,detail.versions[1].id);
    assert.equal(await pdf.text(),sourcePdf.toString());
    const analytics=await api.getHeadAnalytics(token(),{});
    assert.equal(analytics.summary.totalManuscripts,listing.pagination.total);
    const report=await api.getHeadReports(token(),{status:"archived"});
    assert.equal(report.summary.archivedManuscripts,1);
    const exported=await api.getHeadReportExport(token(),{type:"program"},"xlsx");
    assert(exported.size>1000);
    const profile=await api.getHeadProfile(token());
    assert.equal(profile.department_name,"Test Department");
    const notices=await api.getHeadNotifications(token(),"all",1);
    if(notices.items.length)await api.markHeadNotificationsRead(token(),notices.items[0].id);
  }finally{global.fetch=previousFetch;global.window=oldWindow;if(originalExtension)require.extensions[".ts"]=originalExtension;else delete require.extensions[".ts"];}
});
test("a write failure after final-review inserts rolls back the decision, status and notifications together",async()=>{
  await connection.query("INSERT INTO manuscripts(id,student_id,adviser_id,department_head_id,title,status,current_version,submitted_at) VALUES (500,1,4,6,'Rollback review','under_department_head_review',1,NOW())");
  await connection.query("INSERT INTO manuscript_versions(id,manuscript_id,version_number,file_name,file_url,uploaded_by,status) VALUES(500,500,1,'rollback.pdf','https://storage.invalid/rollback.pdf',1,'under_review')");
  await connection.query("INSERT INTO reviews(manuscript_version_id,reviewer_id,reviewer_role,decision,reviewed_at) VALUES(500,4,'adviser','approved',NOW())");
  const original=proxy.getConnection;
  proxy.getConnection=async()=>{
    const lease=await original();
    return {...lease,execute:async(sql,...args)=>{
      if(sql.startsWith("INSERT INTO notifications"))throw new Error("private mutation failure");
      return lease.execute(sql,...args);
    }};
  };
  try{
    const result=await request("/api/head/manuscripts/500/approve",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({currentVersion:1})});
    assert.equal(result.response.status,500);
    const [manuscripts]=await connection.query("SELECT status FROM manuscripts WHERE id=500");
    assert.equal(manuscripts[0].status,"under_department_head_review");
    const [reviews]=await connection.query("SELECT COUNT(*) AS count FROM reviews WHERE manuscript_version_id=500 AND reviewer_role='department_head'");
    assert.equal(reviews[0].count,0);
    const [notices]=await connection.query("SELECT COUNT(*) AS count FROM notifications WHERE manuscript_id=500");assert.equal(notices[0].count,0);
    const [qrRows]=await connection.query('SELECT COUNT(*) AS count FROM manuscript_verifications WHERE manuscript_version_id=500');assert.equal(qrRows[0].count,0);
  }finally{proxy.getConnection=original;}
});

test('student repository provides approved institutional research across departments with real members and filters', async () => {
  const identity = token(3, 'student');
  const result = await request('/api/student/repository?search=Approved%20research', {}, identity);
  assert.equal(result.response.status, 200);
  assert.equal(result.response.headers.get('cache-control'), 'private, no-store');
  assert.equal(result.body.data.pagination.total, 1);
  const record = result.body.data.items[0];
  assert.equal(record.id, '105');
  assert.deepEqual(record.authors, ['Test User 1', 'Test User 2']);
  assert.equal(record.members.length, 2);
  assert.deepEqual(record.keywords, ['energy', 'methods']);
  assert.equal(record.year, 2026);
  assert.equal(record.status, 'Restricted');
  assert.deepEqual(result.body.data.filters.domain, []);
  assert.deepEqual(result.body.data.filters.access, ['Institutional']);
  const detail = await request('/api/student/repository/105', {}, identity);
  assert.equal(detail.response.status, 200);
  assert.equal(detail.body.data.file_name, 'file.pdf');
  assert.equal(detail.body.data.adviser, 'Test User 4');
  for (const forbidden of ['file_url', 'password_hash', 'email', 'remarks', 'reviews', 'similarityReports']) assert(!JSON.stringify(detail.body).includes('"' + forbidden + '"'));
  assert((await request('/api/student/repository?search=User%202', {}, identity)).body.data.items.some(item => item.id === '105'));
  assert.equal((await request('/api/student/repository?department=Other%20Department', {}, identity)).body.data.pagination.total, 0);
  assert.equal((await request('/api/student/repository?program=Engineering&year=2026&access=Institutional', {}, identity)).response.status, 200);
  const first = (await request('/api/student/repository?pageSize=1&page=1', {}, identity)).body.data;
  const second = (await request('/api/student/repository?pageSize=1&page=2', {}, identity)).body.data;
  assert.notEqual(first.items[0].id, second.items[0].id);
  assert.equal((await request('/api/student/repository?search=100%25_study', {}, identity)).body.data.pagination.total, 0);
  const file = await fetch(base + '/api/student/repository/105/file', { headers: { Authorization: 'Bearer ' + identity } });
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'application/pdf');
  assert.equal(await file.text(), sourcePdf.toString());
});

test('student repository denies private manuscripts, invalid roles, inactive users and malformed filters before storage access', async () => {
  const identity = token(3, 'student');
  for (const path of ['', '/105', '/105/file']) {
    assert.equal((await request('/api/student/repository' + path, {}, null)).response.status, 401);
    assert.equal((await request('/api/student/repository' + path, {}, token(6))).response.status, 403);
    assert.equal((await request('/api/student/repository' + path, {}, token(8, 'student'))).response.status, 403);
    assert.equal((await request('/api/student/repository' + path, {}, token(999, 'student'))).response.status, 403);
  }
  const before = reads;
  for (const id of [101, 103, 104, 107, 999]) {
    assert.equal((await request('/api/student/repository/' + id, {}, identity)).response.status, 404);
    assert.equal((await request('/api/student/repository/' + id + '/file', {}, identity)).response.status, 404);
  }
  assert.equal(reads, before);
  for (const query of ['page=0','pageSize=51','year=1899','year=abc','access=Public','domain=Invented','search=' + 'x'.repeat(201),'program=Engineering&program=Education'])
    assert.equal((await request('/api/student/repository?' + query, {}, identity)).response.status, 400, query);
  assert.equal((await request('/api/student/repository/not-an-id', {}, identity)).response.status, 400);
  await connection.query('UPDATE users SET is_active=0 WHERE id=3');
  try { assert.equal((await request('/api/student/repository', {}, identity)).response.status, 403); }
  finally { await connection.query('UPDATE users SET is_active=1 WHERE id=3'); }
  const originalExecute = connection.execute;
  connection.execute = async () => { throw new Error('Simulated database failure'); };
  try {
    const failed = await request('/api/student/repository', {}, identity);
    assert.equal(failed.response.status, 500);
    assert(!JSON.stringify(failed.body).includes('Simulated database failure'));
  } finally { connection.execute = originalExecute; }
});

test('actual student repository client reads SQL-backed list, details and PDF across departments', async () => {
  const fs = require('node:fs'), ts = require('../../client/node_modules/typescript');
  const previousExtension = require.extensions['.ts'], previousFetch = global.fetch;
  require.extensions['.ts'] = (module,filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'), { compilerOptions: { module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022 } }).outputText,filename);
  global.fetch = (url,options) => previousFetch(String(url).replace('http://localhost:5000',base),options);
  try {
    const api = require('../../client/src/services/studentRepositoryService.ts');
    const identity = token(3,'student');
    const listing = await api.getStudentRepository(identity,{ search:'Approved research',program:'Engineering',department:'Test Department',year:'2026',domain:'',access:'Institutional',page:1,pageSize:20 });
    assert.equal(listing.pagination.total,1);
    assert.equal(listing.items[0].id,'105');
    const detail = await api.getStudentRepositoryRecord(identity,listing.items[0].id);
    assert.equal(detail.members.length,2);
    assert.equal(detail.abstract,'Stored abstract');
    const pdf = await api.getStudentRepositoryPdf(identity,Number(detail.id));
    assert.equal(pdf.type,'application/pdf');
    assert.equal(await pdf.text(),sourcePdf.toString());
    await assert.rejects(api.getStudentRepositoryRecord(identity,'104'), /Research not found/);
  } finally {
    global.fetch = previousFetch;
    if(previousExtension) require.extensions['.ts']=previousExtension; else delete require.extensions['.ts'];
  }
});


test('advisers browse the same institutional research and retain private file restrictions', async () => {
  const student = (await request('/api/student/repository', {}, token(3, 'student'))).body.data;
  for (const id of [4, 5]) {
    const identity = token(id, 'adviser');
    const result = await request('/api/student/repository', {}, identity);
    assert.equal(result.response.status, 200);
    assert.deepEqual(result.body.data, student);
    assert.equal((await request('/api/student/repository/105', {}, identity)).response.status, 200);
    assert.equal((await request('/api/student/repository/104', {}, identity)).response.status, 404);
    assert.equal((await request('/api/student/repository?year=abc', {}, identity)).response.status, 400);
    const file = await fetch(base + '/api/student/repository/105/file', { headers: { Authorization: 'Bearer ' + identity } });
    assert.equal(file.status, 200);
    assert.equal(file.headers.get('content-type'), 'application/pdf');
    await file.arrayBuffer();
  }
  await connection.query('UPDATE users SET is_active=0 WHERE id=5');
  try {
    for (const path of ['', '/105', '/105/file']) assert.equal((await request('/api/student/repository' + path, {}, token(5, 'adviser'))).response.status, 403);
  } finally { await connection.query('UPDATE users SET is_active=1 WHERE id=5'); }
});

test('analytics metrics use real distinct manuscripts, complete review history, valid turnaround and intersecting filters',async()=>{
  try {
    for(const [id,status,domain] of [[9001,'approved','Energy'],[9002,'revision_required',null],[9003,'under_adviser_review',null]]) {
      await connection.execute(`INSERT INTO manuscripts(id,student_id,adviser_id,department_head_id,title,status,current_version,submitted_at,academic_year,research_domain)
       VALUES (?,1,4,6,?,?,1,'2020-01-01 08:00:00','2020-2021',?)`,[id,'Analytics fixture '+id,status,domain]);
      await connection.execute("INSERT INTO manuscript_versions(id,manuscript_id,version_number,file_name,file_url,uploaded_by,created_at) VALUES (?,?,1,'analytics.pdf','https://storage.invalid/a.pdf',1,'2019-12-31')",[id,id]);
    }
    await connection.query("INSERT INTO manuscript_versions(id,manuscript_id,version_number,file_name,file_url,uploaded_by,created_at) VALUES (9004,9001,2,'revision.pdf','https://storage.invalid/r.pdf',1,'2020-01-02 08:00:00')");
    await connection.query(`INSERT INTO reviews(manuscript_version_id,reviewer_id,reviewer_role,decision,reviewed_at) VALUES
     (9001,4,'adviser','revision_required','2020-01-01 20:00:00'),
     (9004,4,'adviser','approved','2020-01-02 20:00:00'),
     (9004,6,'department_head','approved','2020-01-03 20:00:00'),
     (9002,4,'adviser','revision_required','2020-01-01 20:00:00'),
     (9003,4,'adviser','pending',NULL)`);
    await connection.query("INSERT INTO manuscript_members(manuscript_id,student_id,is_lead) VALUES (9001,1,1),(9001,2,0)");
    await connection.query(`INSERT INTO activity_logs(user_id,manuscript_id,action,created_at) VALUES
     (6,9001,'repository_view','2020-01-04'),(6,9001,'repository_download','2020-01-05'),
     (6,9001,'repository_view','2020-03-01'),(7,103,'repository_view','2020-01-04')`);
    const path='/api/head/analytics?from=2020-01-01&to=2020-01-31&academicYear=2020-2021&programId=1';
    const {response,body}=await request(path);assert.equal(response.status,200);
    const data=body.data;
    assert.equal(data.overview.totalManuscripts,3);
    assert(Math.abs(data.overview.approvalRate-100/3)<0.0001);
    assert(Math.abs(data.overview.revisionRate-200/3)<0.0001);
    assert.equal(data.overview.averageReviewHours,15);assert.equal(data.overview.timedReviews,4);
    assert.equal(data.byProgram.reduce((n,row)=>n+row.count,0),3);
    assert.deepEqual(data.byYear,[{label:'2020',count:3}]);
    assert.equal(data.byStatus.reduce((n,row)=>n+row.count,0),3);
    assert.deepEqual(data.byDomain,[{label:'Not recorded',count:2},{label:'Energy',count:1}]);
    assert.deepEqual(data.adviserWorkload,[{id:4,name:'Test User 4',totalManuscripts:3,pendingReviews:1,completedReviews:2,revisionRequests:2,averageReviewHours:12}]);
    assert.equal(data.usage.views,1);assert.equal(data.usage.downloads,1);
    assert.deepEqual(data.usage.byMonth,[{label:'2020-01',views:1,downloads:1}]);
    assert.deepEqual(data.usage.mostViewed,[{id:9001,label:'Analytics fixture 9001',count:1}]);
    assert.deepEqual(data.usage.mostDownloaded,data.usage.mostViewed);
    const allMonths=(await request('/api/head/analytics?academicYear=2020-2021')).body.data.usage.byMonth;
    assert.deepEqual(allMonths,[{label:'2020-01',views:1,downloads:1},{label:'2020-02',views:0,downloads:0},{label:'2020-03',views:1,downloads:0}]);
    // A head-stage resubmission becomes actionable at its upload, without a new adviser approval.
    await connection.query("INSERT INTO revision_requests(manuscript_id,manuscript_version_id,requested_by,reviewer_role,remarks,status) VALUES (9001,9004,6,'department_head','Clarify analysis','resolved')");
    await connection.query("INSERT INTO manuscript_versions(id,manuscript_id,version_number,file_name,file_url,uploaded_by,created_at) VALUES (9005,9001,3,'head-revision.pdf','https://storage.invalid/h.pdf',1,'2020-01-05 08:00:00')");
    await connection.query("INSERT INTO reviews(manuscript_version_id,reviewer_id,reviewer_role,decision,reviewed_at) VALUES (9005,6,'department_head','approved','2020-01-06 08:00:00'),(9003,4,'adviser','rejected','2019-12-30')");
    const later=(await request(path)).body.data.overview;
    assert.equal(later.timedReviews,5);assert.equal(later.averageReviewHours,16.8);
    const submissionDay=(await request(path.replace('to=2020-01-31','to=2020-01-01')+'&departmentId=2')).body.data;
    assert.equal(submissionDay.overview.averageReviewHours,16.8);assert.equal(submissionDay.overview.totalManuscripts,3);
    assert.equal(submissionDay.usage.views,0);assert.equal(submissionDay.usage.downloads,0);
    assert.equal((await request(path.replace('programId=1','programId=2'))).body.data.overview.totalManuscripts,0);
    const empty=(await request(path.replace('2020-2021','2021-2022'))).body.data;
    assert.deepEqual(empty.overview,{totalManuscripts:0,approvalRate:null,revisionRate:null,averageReviewHours:null,timedReviews:0});
    assert.deepEqual(empty.byDomain,[]);assert.deepEqual(empty.usage.byMonth,[]);assert.equal(empty.usage.views,0);
    const original=connection.execute;connection.execute=async function(sql,...args){if(sql.includes('research_domain'))throw new Error('private analytics failure');return original.call(this,sql,...args);};
    try {const failed=await request(path);assert.equal(failed.response.status,500);assert(!JSON.stringify(failed.body).includes('private analytics failure'));}finally{connection.execute=original;}
  } finally {await connection.query('DELETE FROM manuscripts WHERE id IN (9001,9002,9003)');}
});

test('domain metadata is validated and department scoped without changing manuscript workflow',async()=>{
  const patch=(id,researchDomain,identity=token())=>request('/api/head/analytics/manuscripts/'+id+'/domain',
    {method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({researchDomain})},identity);
  const [before]=await connection.query('SELECT status,current_version,updated_at FROM manuscripts WHERE id=105');
  assert.equal((await patch(105,'  Energy systems  ')).response.status,200);
  const [after]=await connection.query('SELECT status,current_version,updated_at,research_domain FROM manuscripts WHERE id=105');
  assert.equal(after[0].research_domain,'Energy systems');
  const {research_domain,...workflow}=after[0];assert.deepEqual(workflow,before[0]);
  assert.equal((await patch(103,'Other')).response.status,404);
  assert.equal((await patch(104,'Draft')).response.status,404);
  assert.equal((await patch(105,'Denied',token(4,'adviser'))).response.status,403);
  for(const value of [null,{},'x'.repeat(151)])assert.equal((await patch(105,value)).response.status,400);
  assert.equal((await patch(105,'')).body.data.research_domain,null);
});

test('repository views deduplicate concurrent requests and downloads count only successful completion',async()=>{
  const original=proxy.getConnection;
  proxy.getConnection=async()=>{const c=await pool.getConnection();await c.query('USE '+database);return c;};
  const usage=require('../src/services/repositoryUsageService');
  const {EventEmitter}=require('node:events');
  try {
    await connection.query("DELETE FROM activity_logs WHERE manuscript_id=105 AND action IN ('repository_view','repository_download')");
    const views=await Promise.all(Array.from({length:4},()=>request('/api/head/repository/105')));
    assert(views.every(result=>result.response.status===200));
    let [rows]=await connection.query("SELECT COUNT(*) AS n FROM activity_logs WHERE manuscript_id=105 AND action='repository_view'");assert.equal(rows[0].n,1);
    assert.equal((await request('/api/student/repository/105',{},token(1,'student'))).response.status,200);
    [rows]=await connection.query("SELECT COUNT(*) AS n FROM activity_logs WHERE manuscript_id=105 AND action='repository_view'");assert.equal(rows[0].n,2);
    await connection.query("UPDATE activity_logs SET created_at=DATE_SUB(NOW(),INTERVAL 31 MINUTE) WHERE manuscript_id=105 AND user_id=6 AND action='repository_view'");
    assert.equal((await request('/api/head/repository/105')).response.status,200);
    [rows]=await connection.query("SELECT COUNT(*) AS n FROM activity_logs WHERE manuscript_id=105 AND action='repository_view'");assert.equal(rows[0].n,3);
    const aborted=new EventEmitter();aborted.statusCode=200;usage.trackDownload({method:'GET',user:{id:6}},aborted,105);aborted.emit('close');
    const failed=new EventEmitter();failed.statusCode=500;usage.trackDownload({method:'GET',user:{id:6}},failed,105);failed.emit('finish');
    const headFile=await fetch(base+'/api/head/repository/105/file',{method:'HEAD',headers:{Authorization:'Bearer '+token()}});
    assert.equal(headFile.status,200);
    [rows]=await connection.query("SELECT COUNT(*) AS n FROM activity_logs WHERE manuscript_id=105 AND action='repository_download'");assert.equal(rows[0].n,0);
    const file=await fetch(base+'/api/head/repository/105/file',{headers:{Authorization:'Bearer '+token()}});
    assert.equal(file.status,200);await file.arrayBuffer();
    for(let i=0;i<20;i++){[rows]=await connection.query("SELECT COUNT(*) AS n FROM activity_logs WHERE manuscript_id=105 AND action='repository_download'");if(rows[0].n)break;await new Promise(resolve=>setTimeout(resolve,10));}
    assert.equal(rows[0].n,1);
    const counts=(await request('/api/head/analytics')).body.data.usage;
    assert(counts.views>=3);assert(counts.downloads>=1);
    assert.equal((await request('/api/head/repository/103')).response.status,404);
  }finally{proxy.getConnection=original;}
});

test('all five report types generate scoped paginated previews and complete matching PDF/XLSX snapshots',async()=>{
  const ExcelJS=require('exceljs');
  try{
    for(let i=0;i<36;i++){
      const id=9200+i;
      await connection.execute(`INSERT INTO manuscripts(id,student_id,adviser_id,department_head_id,title,status,current_version,submitted_at,academic_year,research_domain)
       VALUES (?,1,4,6,?,'under_adviser_review',1,'2021-03-01','2021-2022',?)`,[id,('Long recorded manuscript title '+i+' describing research evidence, methods and departmental findings. ').repeat(4),i%2?'Energy systems':null]);
      await connection.execute("INSERT INTO manuscript_versions(id,manuscript_id,version_number,file_name,file_url,uploaded_by,created_at) VALUES (?,?,1,'file.pdf','https://storage.invalid/report.pdf',1,'2021-03-01')",[id,id]);
      await connection.execute("INSERT INTO manuscript_members(manuscript_id,student_id,is_lead) VALUES (?,1,1),(?,2,0)",[id,id]);
    }
    await connection.query("UPDATE manuscripts SET status='approved',approved_at='2021-03-04' WHERE id=9200");
    await connection.query("INSERT INTO reviews(manuscript_version_id,reviewer_id,reviewer_role,decision,reviewed_at) VALUES (9200,4,'adviser','approved','2021-03-02'),(9200,6,'department_head','approved','2021-03-04')");
    await connection.query("INSERT INTO activity_logs(user_id,manuscript_id,action,created_at) VALUES (6,9200,'repository_view','2021-03-05'),(6,9200,'repository_download','2021-03-06')");
    const common='period=custom&from=2021-03-01&to=2021-03-31&academicYear=2021-2022&programId=1&pageSize=2';
    for(const type of ['output','accreditation','workload','review','usage']){
      const path='/api/head/reports?type='+type+'&'+common;
      const result=await request(path);assert.equal(result.response.status,200);
      const report=result.body.data;
      assert.equal(report.department.id,1);assert.equal(report.summary.totalManuscripts,36);assert.equal(report.summary.approvedManuscripts,1);
      assert.equal(report.byDomain.reduce((n,row)=>n+row.count,0),36);
      assert.equal(report.pagination.total,type==='workload'||type==='usage'?1:36);
      assert(report.detailTable.rows.length<=2);assert(report.reportId.match(/^[a-f0-9]{32}$/));
      if(type==='workload')assert.deepEqual(report.items[0],{id:4,name:'Test User 4',totalManuscripts:36,pendingReviews:35,completedReviews:1,revisionRequests:0,averageReviewHours:24});
      if(type==='usage'){assert.equal(report.items[0].views,1);assert.equal(report.items[0].downloads,1);assert.equal(report.metrics[2].value,2);}
      if(type==='output'||type==='review'){assert.equal(report.items[0].authors.length,2);assert.equal(report.items[0].submitted_at,'2021-03-01');}
      const snapshotQuery='type='+type+'&'+common+'&reportId='+report.reportId;
      const second=await request('/api/head/reports?'+snapshotQuery+'&page=2');assert.equal(second.response.status,200);
      assert.equal(second.body.data.generatedAt,report.generatedAt);assert.equal(second.body.data.reportId,report.reportId);
      const xlsx=await fetch(base+'/api/head/reports/export/xlsx?'+snapshotQuery,{headers:{Authorization:'Bearer '+token()}});
      assert.equal(xlsx.status,200);const bytes=Buffer.from(await xlsx.arrayBuffer());
      const book=new ExcelJS.Workbook();await book.xlsx.load(bytes);
      assert.equal(book.getWorksheet('Summary').getCell('B2').value,report.metrics[0].value);
      assert.equal(book.getWorksheet(report.detailTable.title).rowCount-1,report.pagination.total);
      assert.equal(book.getWorksheet('Report scope').getCell('B7').value.toISOString(),report.generatedAt);
      assert(!JSON.stringify(book.model).includes('Other private research'));
      if(type==='review')assert(book.getWorksheet('Manuscript reviews').getColumn(5).values.some(value=>value instanceof Date));
      const pdf=await fetch(base+'/api/head/reports/export/pdf?'+snapshotQuery,{headers:{Authorization:'Bearer '+token()}});
      assert.equal(pdf.status,200);const pdfBytes=Buffer.from(await pdf.arrayBuffer());
      assert(pdfBytes.subarray(0,5).equals(Buffer.from('%PDF-')));assert(pdfBytes.includes(Buffer.from('%%EOF')));
      if(['output','review','accreditation'].includes(type))assert((pdfBytes.toString().match(/\/Type \/Page\b/g)||[]).length>1);
      if(process.env.REPORT_QA_DIR){const fs=require('node:fs'),path=require('node:path');const root=path.resolve(process.env.REPORT_QA_DIR);const allowed=path.resolve(__dirname,'../../tmp/report-qa');assert.equal(root,allowed);fs.mkdirSync(root,{recursive:true});fs.writeFileSync(path.join(root,type+'.pdf'),pdfBytes);fs.writeFileSync(path.join(root,type+'.xlsx'),bytes);}
      assert.equal((await request('/api/head/reports?'+snapshotQuery,{},token(10))).response.status,410);
      assert.equal((await request('/api/head/reports?'+snapshotQuery.replace('programId=1','programId=2'))).response.status,409);
      // Source updates do not mutate a generated report's export.
      if(type==='output'){
        const [source]=await connection.query('SELECT title FROM manuscripts WHERE id=9200');
        await connection.query("UPDATE manuscripts SET title='Changed after generation' WHERE id=9200");
        const same=await fetch(base+'/api/head/reports/export/xlsx?'+snapshotQuery,{headers:{Authorization:'Bearer '+token()}});
        const cached=new ExcelJS.Workbook();await cached.xlsx.load(Buffer.from(await same.arrayBuffer()));
        assert(!JSON.stringify(cached.model).includes('Changed after generation'));
        await connection.execute('UPDATE manuscripts SET title=? WHERE id=9200',[source[0].title]);
        await connection.query('UPDATE users SET department_id=2 WHERE id=1');
        try{assert.equal((await request('/api/head/reports?'+snapshotQuery)).response.status,409);}finally{await connection.query('UPDATE users SET department_id=1 WHERE id=1');}
      }
    }
    const empty=(await request('/api/head/reports?type=output&academicYear=2098-2099')).body.data;
    assert.equal(empty.pagination.total,0);assert.equal(empty.detailTable.rows.length,0);
    for(const query of ['type=unknown','period=invalid','period=custom&from=2021-03-01','from=2021-03-31&to=2021-03-01','programId=3','reportId=invalid','pageSize=51'])assert.equal((await request('/api/head/reports?'+query)).response.status,400,query);
    assert.equal((await request('/api/head/reports?reportId='+'a'.repeat(32))).response.status,410);
    const currentYear=(await request('/api/head/reports?type=output&period=current_year')).body.data.appliedFilters;
    const year=require('../src/utils/revisionDeadline').todayInManila().slice(0,4);assert.equal(currentYear.from,year+'-01-01');assert.equal(currentYear.to,year+'-12-31');
    const original=connection.execute;connection.execute=async function(sql,...args){if(sql.includes('leadAuthor'))throw new Error('private report SQL');return original.call(this,sql,...args);};
    try{const failed=await request('/api/head/reports?type=output');assert.equal(failed.response.status,500);assert(!JSON.stringify(failed.body).includes('private report SQL'));}finally{connection.execute=original;}
  }finally{await connection.query('DELETE FROM manuscripts WHERE id BETWEEN 9200 AND 9235');}
});

test('student and adviser notifications persist read state and enforce account and manuscript access',async()=>{
  await connection.query("INSERT INTO notifications(user_id,manuscript_id,title,message,is_read) VALUES (1,101,'Student notice','Stored',0),(1,103,'Inaccessible','Private',0),(4,101,'Adviser notice','Stored',0),(4,103,'Inaccessible','Private',0)");
  for(const [id,role] of [[1,'student'],[4,'adviser']]){
    const identity=token(id,role),all=await request('/api/notifications?state=all',{},identity);
    assert.equal(all.response.status,200);assert(all.body.data.items.some(item=>item.title=== (role==='student'?'Student notice':'Adviser notice')));
    assert(!all.body.data.items.some(item=>item.title==='Inaccessible'));
    const item=all.body.data.items.find(item=>item.title===(role==='student'?'Student notice':'Adviser notice'));
    assert.equal((await request('/api/notifications/'+item.id+'/read',{method:'PATCH'},token(id===1?4:1,id===1?'adviser':'student'))).response.status,404);
    assert.equal((await request('/api/notifications/'+item.id+'/read',{method:'PATCH'},identity)).body.data.updated,1);
    assert.equal((await request('/api/notifications/'+item.id+'/read',{method:'PATCH'},identity)).body.data.updated,0);
    await request('/api/notifications/read-all',{method:'PATCH'},identity);
    assert.equal((await request('/api/notifications?state=unread',{},identity)).body.data.pagination.total,0);
    assert((await request('/api/notifications?state=read',{},identity)).body.data.items.some(row=>row.id===item.id));
    assert.equal((await request('/api/notifications?state=invalid',{},identity)).response.status,400);
    assert.equal((await request('/api/notifications/-1/read',{method:'PATCH'},identity)).response.status,400);
  }
  assert.equal((await request('/api/notifications',{},null)).response.status,401);
  assert.equal((await request('/api/notifications',{},token())).response.status,403);
  await connection.execute('UPDATE users SET is_active=0 WHERE id=4');
  try{assert.equal((await request('/api/notifications',{},token(4,'adviser'))).response.status,403);}finally{await connection.execute('UPDATE users SET is_active=1 WHERE id=4');}
});

test('QR, PDF processing and storage failures roll back final approval', async () => {
  const qr = require('qrcode'), encode = qr.toString, origin = process.env.PUBLIC_APP_ORIGIN;
  const approved = require('../src/services/approvedPdfService'), create = approved.create;
  const options = {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentVersion:1})};
  try {
    for (const kind of ['encoder','origin','pdf','storage']) {
      approved.create = create;
      process.env.PUBLIC_APP_ORIGIN = origin;
      if (kind === 'encoder') qr.toString = async () => {throw new Error('private encoder failure');};
      else {
        qr.toString=encode;
        if (kind === 'origin') delete process.env.PUBLIC_APP_ORIGIN;
        if (kind === 'pdf') approved.create = async () => { throw Object.assign(new Error('QR area contains manuscript content'), { statusCode: 422 }); };
        if (kind === 'storage') approved.create = async () => { throw new Error('private storage failure'); };
      }
      const result = await request('/api/head/manuscripts/500/approve',options);
      assert.equal(result.response.status,kind === 'origin' ? 503 : kind === 'pdf' ? 422 : 500);
      assert(!JSON.stringify(result.body).includes('private encoder failure'));
      const [records]=await connection.query("SELECT status,approved_at FROM manuscripts WHERE id=500");
      assert.equal(records[0].status,'under_department_head_review');assert.equal(records[0].approved_at,null);
      const [reviews]=await connection.query("SELECT COUNT(*) AS count FROM reviews WHERE manuscript_version_id=500 AND reviewer_role='department_head'");assert.equal(reviews[0].count,0);
      const [images]=await connection.query('SELECT COUNT(*) AS count FROM manuscript_verifications WHERE manuscript_version_id=500');assert.equal(images[0].count,0);
    }
  } finally {qr.toString=encode;approved.create=create;process.env.PUBLIC_APP_ORIGIN=origin;}
});

test('web and mobile file endpoints deliver the approved artifact and change original ETags', async () => {
  const [versions] = await connection.execute('SELECT v.*,q.verified_pdf_object_key,q.verified_pdf_sha256 FROM manuscript_versions v JOIN manuscript_verifications q ON q.manuscript_version_id=v.id WHERE v.manuscript_id=?', [workflowId]);
  const version = versions[0], bytes = objects.get('https://storage.invalid/' + version.verified_pdf_object_key);
  assert.equal(require('../src/services/pdfDocumentService').hashPdf(bytes), version.verified_pdf_sha256);
  assert.equal(version.document_sha256, require('../src/services/pdfDocumentService').hashPdf(sourcePdf));
  const oldDigest = require('node:crypto').createHash('sha256').update(JSON.stringify([version.id,version.version_number,version.file_url,version.document_sha256])).digest('hex');
  for (const [path, identity] of [
    ['/api/manuscripts/'+workflowId+'/file',token(1,'student')],
    ['/api/head/manuscripts/'+workflowId+'/file',token()],
    ['/api/head/repository/'+workflowId+'/file',token()],
    ['/api/student/repository/'+workflowId+'/file',token(3,'student')],
  ]) {
    const response = await fetch(base+path,{headers:{Authorization:'Bearer '+identity,'If-None-Match':`W/"${oldDigest}"`}});
    assert.equal(response.status,200,path);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
    const etag=response.headers.get('etag');assert.notEqual(etag,`W/"${oldDigest}"`);
    const cached=await fetch(base+path,{headers:{Authorization:'Bearer '+identity,'If-None-Match':etag}});
    assert.equal(cached.status,304);
  }
  const [records] = await connection.execute('SELECT COUNT(*) AS count FROM manuscript_verifications WHERE manuscript_version_id=?',[version.id]);
  assert.equal(records[0].count,1);
});

test('anonymous QR verification returns approved version metadata and rejects stale or withdrawn approvals', async () => {
  const [records]=await connection.execute('SELECT q.verification_id,m.current_version,m.approved_at FROM manuscript_verifications q JOIN manuscript_versions v ON v.id=q.manuscript_version_id JOIN manuscripts m ON m.id=v.manuscript_id WHERE m.id=?',[workflowId]);
  const record=records[0], path='/api/repository/verify/'+record.verification_id;
  const verified=await request(path,{},null);
  assert.equal(verified.response.status,200);assert.equal(verified.response.headers.get('cache-control'),'no-store');
  assert.deepEqual(Object.keys(verified.body.data).sort(),['title','authors','verification_id','source_type','approval_status','approved_at','version_number','verification_scope'].sort());
  assert.equal(verified.body.data.source_type,'student_submission');assert.equal(verified.body.data.approval_status,'approved');
  assert.equal(verified.body.data.version_number,2);assert.deepEqual(verified.body.data.authors,['Test User 1','Test User 2']);assert(verified.body.data.approved_at);
  assert.equal((await request('/api/repository/verify/'+record.verification_id.toUpperCase(),{},null)).response.status,200);
  for (const code of ['bad-code','00000000-0000-4000-8000-000000000000']) assert.equal((await request('/api/repository/verify/'+code,{},null)).response.status,404);
  try {
    for(const status of ['draft','under_department_head_review','rejected']) {
      await connection.execute('UPDATE manuscripts SET status=? WHERE id=?',[status,workflowId]);assert.equal((await request(path,{},null)).response.status,404);
    }
    await connection.execute("UPDATE manuscripts SET status='archived' WHERE id=?",[workflowId]);assert.equal((await request(path,{},null)).response.status,200);
    await connection.execute("UPDATE manuscripts SET status='approved',current_version=1 WHERE id=?",[workflowId]);assert.equal((await request(path,{},null)).response.status,404);
    await connection.execute('UPDATE manuscripts SET current_version=2,approved_at=NULL WHERE id=?',[workflowId]);assert.equal((await request(path,{},null)).response.status,404);
    await connection.execute('UPDATE manuscripts SET approved_at=? WHERE id=?',[record.approved_at,workflowId]);
    await connection.execute("UPDATE reviews r JOIN manuscript_versions v ON v.id=r.manuscript_version_id SET r.decision='pending' WHERE v.manuscript_id=? AND r.reviewer_role='department_head'",[workflowId]);assert.equal((await request(path,{},null)).response.status,404);
  } finally {
    await connection.execute("UPDATE manuscripts SET status='approved',current_version=?,approved_at=? WHERE id=?",[record.current_version,record.approved_at,workflowId]);
    await connection.execute("UPDATE reviews r JOIN manuscript_versions v ON v.id=r.manuscript_version_id SET r.decision='approved' WHERE v.manuscript_id=? AND v.version_number=2 AND r.reviewer_role='department_head'",[workflowId]);
  }
  const execute=connection.execute;
  connection.execute=async function(sql,...args){if(sql.includes('FROM manuscript_verifications q'))throw new Error('private database details');return execute.call(this,sql,...args);};
  try {const failed=await request(path,{},null);assert.equal(failed.response.status,500);assert(!JSON.stringify(failed.body).includes('private database details'));}
  finally {connection.execute=execute;}
});

test('public QR verification preserves historical provenance and rejects unpublished records', async () => {
  const code='12345678-1234-4234-8234-123456789abc';
  await connection.execute("INSERT INTO manuscripts(id,title,status,source_type) VALUES (9700,'Historical verification fixture','repository_verified','historical_import')");
  try {
    await connection.execute(`INSERT INTO historical_imports(manuscript_id,authors,adviser_name,research_year,department_id,program_id,source_information,publication_authorized,access_level,imported_by,verification_status,published_at,original_metadata,duplicate_key,verification_id,verified_at)
      VALUES (9700,'["Recorded author"]','Recorded adviser',2000,1,1,'Archive',1,'public_metadata',1,'verified',NOW(),'{}',?, ?,NOW())`,['9'.repeat(64),code]);
    const result=await request('/api/repository/verify/'+code,{},null);assert.equal(result.response.status,200);assert.equal(result.body.data.source_type,'historical_import');assert.match(result.body.data.verification_scope,/not academic approval/);
    await connection.query('UPDATE historical_imports SET publication_authorized=0 WHERE manuscript_id=9700');
    assert.equal((await request('/api/repository/verify/'+code,{},null)).response.status,404);
  } finally {await connection.query('DELETE FROM historical_imports WHERE manuscript_id=9700');await connection.query('DELETE FROM manuscripts WHERE id=9700');}
});

test('student QR view allows only active manuscript authors and returns the saved current-version SVG', async () => {
  const path='/api/manuscripts/'+workflowId+'/qr';
  const [before]=await connection.execute('SELECT COUNT(*) AS count FROM manuscript_verifications');
  for (const student of [1,2]) {
    const result=await request(path,{},token(student,'student'));
    assert.equal(result.response.status,200);assert.equal(result.response.headers.get('cache-control'),'private, no-store');
    assert.deepEqual(Object.keys(result.body.data).sort(),['verification_id','verification_url','qr_svg','version_number'].sort());
    assert.equal(result.body.data.version_number,2);assert.match(result.body.data.qr_svg,/<svg/);
    const [stored]=await connection.execute('SELECT q.* FROM manuscript_verifications q JOIN manuscript_versions v ON v.id=q.manuscript_version_id WHERE v.manuscript_id=?',[workflowId]);
    assert.equal(result.body.data.qr_svg,stored[0].qr_svg);assert.equal(result.body.data.verification_id,stored[0].verification_id);
  }
  assert.equal((await request(path,{},null)).response.status,401);
  assert.equal((await request(path,{},token(4,'adviser'))).response.status,403);
  assert.equal((await request(path,{},token(6,'department_head'))).response.status,403);
  assert.equal((await request(path,{},token(8,'student'))).response.status,403);
  assert.equal((await request(path,{},token(3,'student'))).response.status,404);
  assert.equal((await request('/api/manuscripts/not-an-id/qr',{},token(1,'student'))).response.status,400);
  for(const id of [104,105,107,999999])assert.equal((await request('/api/manuscripts/'+id+'/qr',{},token(1,'student'))).response.status,404);
  try {
    await connection.execute('UPDATE manuscripts SET current_version=1 WHERE id=?',[workflowId]);
    assert.equal((await request(path,{},token(1,'student'))).response.status,404);
  } finally {await connection.execute('UPDATE manuscripts SET current_version=2 WHERE id=?',[workflowId]);}
  const execute=connection.execute;
  connection.execute=async function(sql,...args){if(sql.includes('q.qr_svg'))throw new Error('private QR SQL error');return execute.call(this,sql,...args);};
  try {const failed=await request(path,{},token(1,'student'));assert.equal(failed.response.status,500);assert(!JSON.stringify(failed.body).includes('private QR SQL error'));}
  finally {connection.execute=execute;}
  const [after]=await connection.execute('SELECT COUNT(*) AS count FROM manuscript_verifications');assert.equal(after[0].count,before[0].count);
});


test('adviser self-registration, verification, department approval, login guards and safe removal', async () => {
  const email = require('../src/services/emailService');
  const originalMail = email.sendOrLog;
  const sent = [];
  email.sendOrLog = async mail => { sent.push(mail); };
  const json = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const input = { first_name: 'New', last_name: 'Adviser', email: 'new.adviser@evsu.edu.ph', password: 'password123', department_id: 1, role: 'adviser' };
    for (const role of ['admin','department_head','administrator']) assert.equal((await request('/api/auth/register', json({ ...input, role }), null)).response.status, 400);
    assert.equal((await request('/api/auth/register', json({ ...input, program_id: 1 }), null)).response.status, 400);
    const created = await request('/api/auth/register', json(input), null);
    assert.equal(created.response.status, 201);
    const id = created.body.data.user.id;
    const [[stored]] = await connection.execute('SELECT account_status,program_id,email_verified_at FROM users WHERE id=?', [id]);
    assert.equal(stored.account_status, 'pending'); assert.equal(stored.program_id, null); assert.equal(stored.email_verified_at, null);
    assert(!(await request('/api/head/adviser-requests')).body.data.some(u => u.id === id));
    const linkToken = sent[0].text.match(/token=([a-f0-9]{64})/)[1];
    assert.equal((await request('/api/auth/verify-email', json({ token: linkToken }), null)).response.status, 200);
    const [[notice]] = await connection.execute("SELECT COUNT(*) AS total FROM notifications WHERE user_id=6 AND type='adviser_account_request'");
    assert.equal(Number(notice.total), 1);
    for (const path of ['/api/auth/login','/api/auth/login/code']) {
      const blocked = await request(path, json(input), null);
      assert.equal(blocked.response.status,403); assert.equal(blocked.body.code,'ACCOUNT_PENDING_APPROVAL');
    }
    assert.equal((await request('/api/auth/me', {}, token(id,'adviser'))).body.code,'ACCOUNT_PENDING_APPROVAL');
    assert((await request('/api/head/adviser-requests')).body.data.some(u => u.id === id));
    assert(!(await request('/api/head/adviser-requests', {}, token(7))).body.data.some(u => u.id === id));
    for (const role of ['student','adviser','admin']) assert.equal((await request('/api/head/adviser-requests', {}, token(6,role))).response.status,403);
    for (const action of ['approve','reject']) assert.equal((await request('/api/head/adviser-requests/'+id+'/'+action,json({}),token(7))).response.status,404);
    assert.equal((await request('/api/head/advisers/'+id,{method:'DELETE'},token(7))).response.status,404);
    assert.equal((await request('/api/head/adviser-requests/'+id+'/reject',json({reason:'x'.repeat(1001)}))).response.status,400);
    assert.equal((await request('/api/head/adviser-requests/'+id+'/approve',json({}))).response.status,200);
    assert.equal((await request('/api/head/adviser-requests/'+id+'/approve',json({}))).response.status,409);
    assert.equal((await request('/api/auth/login',json(input),null)).response.status,200);
    assert.equal((await request('/api/head/advisers/4',{method:'DELETE'})).response.status,409);
    const [activeReview] = await connection.execute("INSERT INTO manuscripts(student_id,adviser_id,title,status) VALUES(1,?,'Removal conflict test','under_adviser_review')",[id]);
    assert.equal((await request('/api/head/advisers/'+id,{method:'DELETE'})).response.status,409);
    await connection.execute("UPDATE manuscripts SET status='approved' WHERE id=?",[activeReview.insertId]);
    assert.equal((await request('/api/head/advisers/'+id,{method:'DELETE'})).response.status,200);
    assert.equal((await request('/api/auth/me',{},token(id,'adviser'))).response.status,403);
    const rejected = await request('/api/auth/register',json({...input,email:'rejected.adviser@evsu.edu.ph'}),null);
    const rejectedId = rejected.body.data.user.id;
    await connection.execute('UPDATE users SET email_verified_at=NOW() WHERE id=?',[rejectedId]);
    const execute = connection.execute;
    connection.execute = function(sql, ...args) { if (sql.startsWith('INSERT INTO activity_logs')) return Promise.reject(new Error('simulated activity log failure')); return execute.call(this,sql,...args); };
    try { assert.equal((await request('/api/head/adviser-requests/'+rejectedId+'/approve',json({}))).response.status,500); }
    finally { connection.execute = execute; }
    const [[unchanged]] = await connection.execute('SELECT account_status FROM users WHERE id=?',[rejectedId]);
    assert.equal(unchanged.account_status,'pending');
    assert.equal((await request('/api/head/adviser-requests/'+rejectedId+'/reject',json({reason:'Wrong department'}))).response.status,200);
    assert.equal((await request('/api/auth/me',{},token(rejectedId,'adviser'))).body.code,'ACCOUNT_REJECTED');
    const [[logged]] = await connection.execute("SELECT COUNT(*) AS total FROM activity_logs WHERE user_id=6 AND action IN ('adviser_account_approve','adviser_account_reject','adviser_account_remove')");
    assert.equal(Number(logged.total),3);
    const denied = await request('/api/auth/login',json({...input,email:'rejected.adviser@evsu.edu.ph'}),null);
    assert.equal(denied.body.code,'ACCOUNT_REJECTED'); assert.match(denied.body.message,/Wrong department/);
    const student = await request('/api/auth/register',json({...input,email:'unchanged.student@evsu.edu.ph',role:'student',program_id:1}),null);
    assert.equal(student.response.status,201); assert.equal(student.body.data.user.account_status,'approved');
    assert.equal((await request('/api/auth/login',json({...input,email:'unchanged.student@evsu.edu.ph'}),null)).body.code,'EMAIL_NOT_VERIFIED');
  } finally { email.sendOrLog = originalMail; }
});


test('background approval durably queues, deduplicates and completes only with a verified PDF', async () => {
  const options={method:'POST',headers:{'Content-Type':'application/json',Prefer:'respond-async'},body:JSON.stringify({currentVersion:1,remarks:'Background approval'})};
  const url='/api/head/manuscripts/500/approve';
  const queued=await request(url,options);
  assert.equal(queued.response.status,202);assert.equal(queued.body.data.status,'queued');
  const duplicate=await request(url,options);assert.equal(duplicate.body.data.jobId,queued.body.data.jobId);
  const lock=await pool.getConnection();
  try{
    await lock.query('USE '+database);await lock.beginTransaction();
    await lock.query('SELECT id FROM manuscripts WHERE id=500 FOR UPDATE');
    const retry=await request(url,{...options,signal:AbortSignal.timeout(2000)});
    assert.equal(retry.response.status,202,'Retry acknowledgement does not wait for the running manuscript transaction');
  }finally{await lock.rollback();await lock.query('USE '+connection.config.database);lock.release();}
  assert.ok([403,404].includes((await request(url,options,token(7))).response.status));
  const detail=await request('/api/head/manuscripts/500');
  assert.equal(detail.body.data.approval_processing,true);assert.equal(detail.body.data.permissions.canReview,false);
  assert.equal(detail.body.data.status,'under_department_head_review');
  const sync=await request(url,{...options,headers:{'Content-Type':'application/json'}});assert.equal(sync.response.status,409);
  const [before]=await connection.query('SELECT COUNT(*) AS count FROM manuscript_verifications WHERE manuscript_version_id=500');assert.equal(before[0].count,0);
  await require('../src/services/approvalJobService').tick();
  const [jobs]=await connection.query('SELECT status FROM manuscript_approval_jobs WHERE manuscript_version_id=500');assert.equal(jobs[0].status,'completed');
  const [approved]=await connection.query('SELECT status FROM manuscripts WHERE id=500');assert.equal(approved[0].status,'approved');
  const [artifacts]=await connection.query('SELECT verified_pdf_sha256 FROM manuscript_verifications WHERE manuscript_version_id=500');assert.match(artifacts[0].verified_pdf_sha256,/^[a-f0-9]{64}$/);
  const done=await request(url,options);assert.equal(done.response.status,200);assert.equal(done.body.data.status,'completed');
  const [reviews]=await connection.query("SELECT COUNT(*) AS count FROM reviews WHERE manuscript_version_id=500 AND reviewer_role='department_head'");assert.equal(reviews[0].count,1);
});

test('background approval records failures, rolls back approval, and recovers a stale claim on retry', async () => {
  await connection.query("INSERT INTO manuscripts(id,student_id,adviser_id,department_head_id,title,status,current_version,submitted_at) VALUES(501,1,4,6,'Background retry','under_department_head_review',1,NOW())");
  await connection.query("INSERT INTO manuscript_versions(id,manuscript_id,version_number,file_name,file_url,uploaded_by,status) VALUES(501,501,1,'retry.pdf','https://storage.invalid/retry.pdf',1,'under_review')");
  await connection.query("INSERT INTO reviews(manuscript_version_id,reviewer_id,reviewer_role,decision,reviewed_at) VALUES(501,4,'adviser','approved',NOW())");
  const options={method:'POST',headers:{'Content-Type':'application/json',Prefer:'respond-async'},body:JSON.stringify({currentVersion:1})};
  const queued=await request('/api/head/manuscripts/501/approve',options);assert.equal(queued.response.status,202);
  const pdf=require('../src/services/approvedPdfService'),create=pdf.create;
  pdf.create=async()=>{throw Object.assign(new Error('QR area contains manuscript content'),{statusCode:422});};
  try{await require('../src/services/approvalJobService').tick();}finally{pdf.create=create;}
  const [jobs]=await connection.query('SELECT status,error_message FROM manuscript_approval_jobs WHERE manuscript_version_id=501');assert.equal(jobs[0].status,'failed');assert.match(jobs[0].error_message,/QR area/);
  const [records]=await connection.query('SELECT status,approved_at FROM manuscripts WHERE id=501');assert.equal(records[0].status,'under_department_head_review');assert.equal(records[0].approved_at,null);
  const [notices]=await connection.query("SELECT message FROM notifications WHERE manuscript_id=501 AND title='Manuscript approval needs attention'");assert.equal(notices.length,1);
  const retried=await request('/api/head/manuscripts/501/approve',options);assert.equal(retried.body.data.jobId,queued.body.data.jobId);
  await connection.query("UPDATE manuscript_approval_jobs SET status='processing',updated_at=DATE_SUB(NOW(),INTERVAL 11 MINUTE) WHERE manuscript_version_id=501");
  await require('../src/services/approvalJobService').tick();
  const [done]=await connection.query('SELECT status FROM manuscript_approval_jobs WHERE manuscript_version_id=501');assert.equal(done[0].status,'completed');
});
