const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const {adminQrStatus,adminQrIdentifier,adminQrDate,qrCandidate}=require('../src/utils/adminQr.ts');
const record={source_type:'student_submission',status:'approved',repository_eligible:1,student_qr_eligible:1,student_verification_id:'student-code',approved_at:'2026-10-15',verified_at:null};
test('student QR status requires repository access and public verification evidence',()=>{
  assert.equal(adminQrStatus(record),'Valid');
  assert.equal(adminQrStatus({...record,repository_eligible:0}),'Not eligible');
  assert.equal(adminQrStatus({...record,student_qr_eligible:0}),'Not eligible');
  assert.equal(adminQrStatus({...record,student_verification_id:null}),'Not issued');
  assert.equal(adminQrIdentifier(record),'student-code');
  assert.equal(adminQrDate(record),'2026-10-15');
});
test('historical records use historical QR, verification date and stored SVG availability',()=>{
  const historical={...record,source_type:'historical_import',status:'repository_verified',verification_id:'historical-code',historical_qr_available:1,verified_at:'2026-10-14'};
  assert.equal(adminQrStatus(historical),'Valid');
  assert.equal(adminQrIdentifier(historical),'historical-code');
  assert.equal(adminQrDate(historical),'2026-10-14');
  assert.equal(adminQrStatus({...historical,historical_qr_available:0}),'Not issued');
  assert.equal(adminQrStatus({...historical,verification_id:null}),'Not issued');
  assert.equal(adminQrStatus({...historical,repository_eligible:0}),'Not eligible');
});
test('only approved, archived or verified records enter the QR management list',()=>{
  for(const status of ['approved','archived','repository_verified']) assert.equal(qrCandidate({...record,status}),true);
  for(const status of ['draft','under_adviser_review','rejected','pending_verification']) assert.equal(qrCandidate({...record,status}),false);
});
