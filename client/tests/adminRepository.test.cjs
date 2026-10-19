const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const {repositoryPublication,repositoryQr,repositoryInWorkflow,repositoryYear}=require('../src/utils/adminRepository.ts');
const record={status:'approved',source_type:'student_submission',repository_eligible:0,student_verification_id:'old-code',academic_year:null,research_year:null};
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
test('workflow excludes draft, rejected and approved records; year uses stored metadata',()=>{
  for(const status of ['draft','rejected','approved','archived','repository_verified']) assert.equal(repositoryInWorkflow({...record,status}),false);
  for(const status of ['under_adviser_review','department_head_revision_required','pending_verification']) assert.equal(repositoryInWorkflow({...record,status}),true);
  assert.equal(repositoryYear(record),'Not recorded');
  assert.equal(repositoryYear({...record,research_year:2020}),'2020');
  assert.equal(repositoryYear({...record,academic_year:'2025-2026',research_year:2020}),'2025-2026');
});
