// Uses connection-local TEMPORARY tables. Never changes or deletes application records.
const {test,before,after} = require('node:test');
const assert = require('node:assert/strict');
require('dotenv').config({quiet:true});
const db=require('../src/db/database');
const model=require('../src/models/adminAnalyticsModel');
const validation=require('../src/validators/adminAnalyticsValidation');
let connection;
before(async()=>{
  connection=await db.getConnection();
  const definitions={
    departments:'id INT PRIMARY KEY,name VARCHAR(200)',programs:'id INT PRIMARY KEY,name VARCHAR(200),department_id INT',
    users:'id INT PRIMARY KEY,role VARCHAR(30),is_active INT,department_id INT,program_id INT,email VARCHAR(254),created_at DATETIME',
    manuscripts:'id INT PRIMARY KEY,student_id INT,status VARCHAR(50),submitted_at DATETIME,academic_year VARCHAR(20)',
    manuscript_members:'manuscript_id INT,student_id INT',
    historical_imports:'manuscript_id INT PRIMARY KEY,department_id INT,program_id INT',
    enrollment_batches:'id INT PRIMARY KEY,department_id INT,academic_year VARCHAR(20),semester VARCHAR(30),start_date DATE,expiration_date DATE',
    enrollment_records:'id INT PRIMARY KEY,batch_id INT,email VARCHAR(254),start_date DATE,expiration_date DATE',
  };
  for(const [table,columns] of Object.entries(definitions))await connection.query(`CREATE TEMPORARY TABLE ${table} (${columns})`);
  await connection.query("INSERT INTO departments VALUES(1,'Engineering'),(2,'Education'),(3,'No submissions')");
  await connection.query("INSERT INTO programs VALUES(1,'Civil',1),(2,'Teaching',2),(3,'Empty',3),(4,'No manuscripts',1)");
  await connection.query(`INSERT INTO users VALUES(9,'administrator',1,NULL,NULL,'admin@evsu.edu.ph','2026-01-01'),(10,'administrator',0,NULL,NULL,'disabled@evsu.edu.ph','2026-01-01'),
    (1,'student',1,1,1,'one@evsu.edu.ph','2026-01-01'),(2,'student',1,2,2,'two@evsu.edu.ph','2026-02-01'),(3,'adviser',1,1,NULL,'adviser@evsu.edu.ph','2026-01-01'),(4,'department_head',1,1,NULL,'head@evsu.edu.ph','2026-01-01')`);
  await connection.query(`INSERT INTO manuscripts VALUES(1,1,'approved','2026-01-15','2025-2026'),(2,1,'revision_required','2026-03-31 23:59:59','2025-2026'),
    (3,2,'submitted','2026-03-20','2025-2026'),(4,1,'draft',NULL,'2025-2026'),(5,NULL,'repository_verified',NULL,NULL),
    (6,1,'archived','2025-12-01','2025-2026'),(7,1,'department_head_revision_required','2026-04-01','2025-2026')`);
  await connection.query('INSERT INTO historical_imports VALUES(5,2,2)');
  await connection.query('INSERT INTO manuscript_members VALUES(1,1),(1,2),(2,1),(2,2),(6,1)');
  await connection.query("INSERT INTO enrollment_batches VALUES(1,1,'2025-2026','First semester','2026-01-01','2026-03-31'),(2,1,'2025-2026','First semester','2026-01-01','2026-03-31'),(3,2,'2025-2026','Second semester','2026-03-01','2026-06-01')");
  await connection.query("INSERT INTO enrollment_records VALUES(1,1,'one@evsu.edu.ph',NULL,NULL),(2,2,'one@evsu.edu.ph',NULL,NULL),(3,3,'two@evsu.edu.ph',NULL,NULL)");
});
after(async()=>{if(connection)connection.release();await db.end();});
const analytics=input=>model.analytics(9,validation.parse(input),run=>run(connection));
test('real MySQL aggregation excludes drafts and includes historical imports and empty departments',async()=>{
  const data=await analytics({});
  assert.equal(data.summary.submitted,6);assert.equal(data.summary.approved,2);assert.equal(data.summary.returned,2);assert.equal(data.summary.pending,1);
  assert.equal(data.summary.students,2);assert.equal(data.summary.advisers,1);assert.equal(data.summary.heads,1);
  assert.equal(data.departments[2].submitted,0);assert.equal(data.departments[2].approvalRate,0);
  assert.equal(data.programs.find(p=>p.id===4).submitted,0);
});
test('real MySQL department/program/status/year/date filters and inclusive end dates are consistent',async()=>{
  const dept=await analytics({departmentId:'1'});assert.equal(dept.summary.submitted,4);assert.equal(dept.summary.programs,2);
  const program=await analytics({programId:'2'});assert.equal(program.summary.departments,1);assert.equal(program.summary.submitted,2);assert.equal(program.summary.students,1);
  const status=await analytics({status:'approved'});assert.equal(status.summary.submitted,1);assert.equal(status.summary.approved,1);
  const dates=await analytics({from:'2026-03-01',to:'2026-03-31'});assert.equal(dates.summary.submitted,2);assert.equal(dates.summary.returned,1);assert.equal(dates.summary.students,0);
  const year=await analytics({academicYear:'2025-2026'});assert.equal(year.summary.submitted,5);assert.equal(year.summary.students,2);
});
test('real MySQL overlapping enrollment batches never duplicate counts and semester uses submission date evidence',async()=>{
  const data=await analytics({academicYear:'2025-2026',semester:'First semester'});
  assert.equal(data.summary.submitted,2);assert.equal(data.summary.students,1);assert.equal(data.summary.approved,1);assert.equal(data.summary.returned,1);
  assert.equal(data.departments.find(d=>d.id===2).submitted,0);assert.equal(data.departments.find(d=>d.id===1).approvalRate,50);
  const second=await analytics({semester:'Second semester'});assert.equal(second.summary.submitted,1);
  await assert.rejects(model.analytics(10,validation.parse({}),run=>run(connection)),{statusCode:403});
});
