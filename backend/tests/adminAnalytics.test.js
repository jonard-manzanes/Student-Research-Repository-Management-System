const {test,after} = require('node:test');
const assert = require('node:assert/strict');
const model = require('../src/models/adminAnalyticsModel');
const validation = require('../src/validators/adminAnalyticsValidation');
const reports = require('../src/services/adminReportService');
const {pdf} = require('../src/services/adminReportPdfService');
const db = require('../src/db/database');
after(()=>db.end());
const filters = validation.parse({});
const dimensions = {departments:[{id:1,name:'Engineering'},{id:2,name:'Education'},{id:3,name:'No research'}],programs:[{id:1,name:'Civil',department_id:1},{id:2,name:'Teaching',department_id:2},{id:3,name:'Empty program',department_id:3}]};
const aggregate = [
  {department_id:1,program_id:1,status:'approved',month:'2026-01',year:'2026',academic_year:'2025-2026',count:'2'},
  {department_id:1,program_id:1,status:'revision_required',month:'2026-03',year:'2026',academic_year:'2025-2026',count:'1'},
  {department_id:2,program_id:2,status:'submitted',month:'2026-03',year:'2026',academic_year:'2025-2026',count:'1'},
  {department_id:2,program_id:2,status:'repository_verified',month:null,year:null,academic_year:null,count:'1'},
  {department_id:null,program_id:null,status:'rejected',month:null,year:null,academic_year:null,count:'1'},
];
function sample() {
  return {...model.build(dimensions.departments,dimensions.programs,[{department_id:1,program_id:1,role:'student',count:'3'},{department_id:1,program_id:null,role:'adviser',count:'2'}],aggregate),
    options:{...dimensions,academicYears:['2025-2026'],semesters:['First semester'],periods:[]},academicPeriods:[{label:'2025-2026',count:4}],notes:model.NOTES,generatedAt:'2026-12-11T04:00:00Z',appliedFilters:filters};
}
test('aggregation includes empty departments/programs, unknown dimensions and disjoint status totals',()=>{
  const data=sample();
  assert.deepEqual(data.summary,{departments:3,programs:3,students:3,advisers:2,heads:0,submitted:6,approved:2,pending:1,returned:1});
  assert.equal(data.departments[0].approvalRate,2/3*100);
  assert.equal(data.departments[2].submitted,0);assert.equal(data.departments[2].programs,1);assert.equal(data.departments[2].approvalRate,0);
  assert.equal(data.programs[2].submitted,0);assert.equal(data.departments[1].approved,0);
  assert.equal(data.unassigned.manuscripts,1);assert.equal(data.charts.monthly.find(r=>r.label==='Not recorded').count,2);
  assert.equal(data.charts.monthly.find(r=>r.label==='2026-02').count,0);
});
test('filters reject arrays, malformed dates, reversed dates, unknown statuses and unsafe identifiers',()=>{
  for(const input of [{departmentId:['1']},{programId:'1 OR 1=1'},{from:'2026-02-30'},{from:'2026-02-01',to:'2026-01-01'},{status:'draft'},{semester:[]},{academicYear:{}}])assert.throws(()=>validation.parse(input),{statusCode:400});
  assert.equal(validation.parse({from:'2024-02-29'}).from,'2024-02-29');
  assert.throws(()=>validation.report({type:'unknown'}),{statusCode:400});
});
test('queries parameterize every filter and semester uses EXISTS rather than multiplying manuscript rows',()=>{
  const parsed=validation.parse({departmentId:'1',programId:'2',academicYear:'2025-2026',semester:'First semester',status:'approved',from:'2026-01-01',to:'2026-12-31'});
  const scope=model.manuscriptScope(parsed);
  assert.deepEqual(scope.values,[1,2,'2025-2026','approved','2026-01-01','2026-12-31','First semester']);
  assert.match(scope.sql,/EXISTS/);assert.match(scope.sql,/eb.academic_year=m.academic_year/);assert.match(scope.sql,/DATE_ADD\(COALESCE/);
  assert.doesNotMatch(scope.sql,/First semester/);
});
test('analytics denies inactive administrators before data queries and validates program ownership',async()=>{
  let calls=0;
  await assert.rejects(model.analytics(9,filters,run=>run({execute:async()=>{calls++;return [[]];}})),{statusCode:403});assert.equal(calls,1);
  const results=[[{id:9}],dimensions.departments,dimensions.programs];
  await assert.rejects(model.analytics(9,validation.parse({departmentId:'1',programId:'2'}),run=>run({execute:async()=>[results.shift()]})),/Program does not belong/);
  await assert.rejects(model.analytics(9,filters,()=>{throw new Error('database unavailable');}),/database unavailable/);
});
test('all report types use the same scope and retain institutional header, summary and detail tables',()=>{
  const signatures=new Set();
  for(const type of Object.keys(validation.REPORT_TYPES)){
    const report=reports.present(sample(),type);signatures.add(JSON.stringify(report.sections.map(s=>s.title)));
    const csv=reports.csv(report);
    assert(csv.startsWith('\uFEFF'));assert.match(csv,/Eastern Visayas State University/);assert.match(csv,/Generated at/);assert.match(csv,/Submitted manuscripts/);assert(report.sections.length>0);
    assert.equal(report.summary.find(s=>s.label==='Submitted manuscripts').value,6);
  }
  assert.equal(signatures.size,6);
  for(const unsafe of ['=HYPERLINK("evil")',' +SUM(1,2)','@formula','\t=1','-1+1'])assert(reports.cell(unsafe).startsWith('"\''));
  assert.equal(reports.cell('Dela "Cruz", Juan'),'"Dela ""Cruz"", Juan"');
});
test('PDF is readable and paginates long tables while keeping every row and institutional title',async()=>{
  const report=reports.present(sample(),'institution');
  report.sections[0].rows=Array.from({length:90},(_,i)=>['Department '+i,3,30,4,1,20,12,5,3,'60.0%']);
  const buffer=await pdf(report);
  assert.equal(buffer.subarray(0,5).toString(),'%PDF-');
  const parsed=await require('pdf-lib').PDFDocument.load(buffer);assert(parsed.getPageCount()>2);assert.equal(parsed.getTitle(),validation.REPORT_TYPES.institution);
  const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task=getDocument({data:new Uint8Array(buffer),useSystemFonts:true});const doc=await task.promise;
  const texts=[];for(let i=1;i<=doc.numPages;i++)texts.push((await(await doc.getPage(i)).getTextContent()).items.map(t=>t.str).join(' '));
  assert(texts.every(t=>t.includes('Eastern Visayas State University')));assert(texts.some(t=>t.includes('Department 89')));assert(texts.every(t=>/Page \d+ of/.test(t)));
  await task.destroy();
});
