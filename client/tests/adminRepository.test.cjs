const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const {repositoryAddedDate,repositoryDisplayStatus,repositoryPublication,repositoryQr,repositoryInWorkflow,repositoryYear}=require('../src/utils/adminRepository.ts');
const record={status:'approved',source_type:'student_submission',repository_eligible:0,student_verification_id:'old-code',academic_year:null,research_year:null};
test('repository status and dates distinguish archived records from submissions',()=>{
  const dated={...record,created_at:'2026-01-01',submitted_at:'2026-02-01',imported_at:null};
  assert.equal(repositoryDisplayStatus(dated),'approved');
  assert.equal(repositoryAddedDate(dated),'2026-02-01');
  assert.equal(repositoryDisplayStatus({...dated,status:'submitted'}),'under_adviser_review');
  assert.equal(repositoryAddedDate({...dated,status:'submitted'}),'2026-02-01');
  assert.equal(repositoryAddedDate({...dated,status:'draft',submitted_at:null}),'2026-01-01');
  assert.equal(repositoryDisplayStatus({...dated,status:'repository_verified',repository_eligible:1}),'archived');
  assert.equal(repositoryAddedDate({...dated,source_type:'historical_import',imported_at:'2026-03-01'}),'2026-03-01');
  assert.equal(repositoryAddedDate({...dated,source_type:'historical_import'}),'2026-01-01');
});
test('approval alone does not claim publication or valid QR',()=>{
  assert.equal(repositoryPublication(record),'Not yet published');
  assert.equal(repositoryQr(record),'Not generated');
  assert.equal(repositoryPublication({...record,repository_eligible:1}),'Published');
  assert.equal(repositoryQr({...record,repository_eligible:1}),'Valid');
  assert.equal(repositoryQr({...record,repository_eligible:1,student_verification_id:null}),'Not generated');
  assert.equal(repositoryPublication({...record,status:'archived',repository_eligible:1}),'Archived');
});
test('historical QR identifies archived records independently of public publication permission',()=>{
  const historical={...record,source_type:'historical_import',status:'archived',historical_qr_available:1,repository_eligible:1,verification_id:'historical-code'};
  assert.equal(repositoryQr(historical),'Valid');
  assert.equal(repositoryQr({...historical,verification_id:null}),'Not generated');
  assert.equal(repositoryQr({...historical,repository_eligible:0}),'Valid');
  assert.equal(repositoryQr({...historical,historical_qr_available:0}),'Not generated');
});
test('workflow excludes draft, rejected and approved records; research year matches public catalog',()=>{
  for(const status of ['draft','rejected','approved','archived','repository_verified']) assert.equal(repositoryInWorkflow({...record,status}),false);
  for(const status of ['under_adviser_review','department_head_revision_required','pending_verification']) assert.equal(repositoryInWorkflow({...record,status}),true);
  assert.equal(repositoryYear(record),'Not recorded');
  assert.equal(repositoryYear({...record,approved_at:'2026-01-01T00:00:00.000Z',academic_year:'2024-2025'}),'2026');
  assert.equal(repositoryYear({...record,approved_at:'2025-12-31 23:59:59'}),'2025');
  assert.equal(repositoryYear({...record,approved_at:'invalid'}),'Not recorded');
  assert.equal(repositoryYear({...record,source_type:'historical_import',research_year:2020,academic_year:'2025-2026'}),'2020');
  assert.equal(repositoryYear({...record,source_type:'historical_import',approved_at:'2026-01-01'}),'Not recorded');
});

test('display status preserves workflow and publication evidence',()=>{
 assert.equal(repositoryDisplayStatus({...record,repository_eligible:1}),'published');
 assert.equal(repositoryDisplayStatus({...record,status:'archived',repository_eligible:0}),'archived');
 for (const [status,label] of [['adviser_approved','under_department_head_review'],['department_head_revision_required','revision_required'],['pending_verification','pending_verification'],['rejected','rejected']]) assert.equal(repositoryDisplayStatus({...record,status}),label);
});
