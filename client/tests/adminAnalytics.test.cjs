const {test,afterEach}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
for(const extension of ['.ts','.tsx'])require.extensions[extension]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,filename);
require.extensions['.css']=()=>{};
const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');
const {performanceRows,analyticsDateError}=require('../src/utils/adminAnalytics.ts');
const {AnalyticsFilters}=require('../src/components/admin/AnalyticsFilters.tsx');
const {DepartmentPerformanceTable}=require('../src/components/admin/DepartmentPerformanceTable.tsx');
const {AnalyticsChart}=require('../src/components/admin/AnalyticsChart.tsx');
const {AdminReportModal}=require('../src/components/admin/AdminReportModal.tsx');
const {emptyAnalyticsFilters,adminReportTypes}=require('../src/types/adminAnalytics.ts');
const service=require('../src/services/adminAnalyticsService.ts');
const originalFetch=global.fetch;afterEach(()=>{global.fetch=originalFetch;});
const row=(id,name,submitted)=>({id,name,departmentId:null,programs:1,students:3,advisers:2,heads:1,submitted,approved:0,pending:submitted,returned:0,approvalRate:0});
const options={departments:[{id:1,name:'Engineering'},{id:2,name:'Education'}],programs:[{id:1,name:'Civil',department_id:1},{id:2,name:'Teaching',department_id:2}],academicYears:['2025-2026'],semesters:['First semester'],periods:[{academic_year:'2025-2026',semester:'First semester'}]};
test('department sorting is numeric, search is case-insensitive and input data stays unchanged',()=>{
  const rows=[row(1,'Engineering',10),row(2,'Education',2),row(3,'No submissions',0)];
  assert.deepEqual(performanceRows(rows,'','submitted','asc').map(r=>r.id),[3,2,1]);
  assert.deepEqual(performanceRows(rows,' ENGINEER ','name','asc').map(r=>r.id),[1]);
  assert.deepEqual(rows.map(r=>r.id),[1,2,3]);assert.equal(analyticsDateError({...emptyAnalyticsFilters,from:'2026-12-11',to:'2026-01-01'}),'Start date must not be after end date.');
});
test('filters constrain program choices to the selected department and include all scope controls',()=>{
  const markup=renderToStaticMarkup(React.createElement(AnalyticsFilters,{value:{...emptyAnalyticsFilters,departmentId:'1'},onChange:()=>{},options,prefix:'test',reset:true}));
  for(const label of ['Department','Program','Academic year','Semester','Manuscript status','Start date','End date (inclusive)','Reset Filters'])assert(markup.includes(label));
  assert(markup.includes('Civil'));assert(!markup.includes('Teaching'));
});
test('performance table initially paginates ten rows, exposes sort buttons and retains zeros',()=>{
  const markup=renderToStaticMarkup(React.createElement(DepartmentPerformanceTable,{rows:Array.from({length:13},(_,i)=>row(i,'Department '+String(i).padStart(2,'0'),0)),onDetails:()=>{}}));
  assert.equal((markup.match(/View Details<\/button>/g)||[]).length,10);assert(markup.includes('Rows per page'));assert(markup.includes('of 13 departments'));assert(markup.includes('0.0%'));assert(markup.includes('aria-sort="ascending"'));
});
test('charts expose exact accessible values, empty states and unrounded approval rates',()=>{
  const markup=renderToStaticMarkup(React.createElement(AnalyticsChart,{title:'Rates',rows:[{label:'Engineering',count:100/3}],percent:true}));assert(markup.includes('33.3%'));assert(markup.includes('Engineering: 33.3%'));
  assert(renderToStaticMarkup(React.createElement(AnalyticsChart,{title:'Empty',rows:[]})).includes('No matching submissions'));
});
test('report dialog offers six types, PDF and CSV and inherits the selected scope',()=>{
  const markup=renderToStaticMarkup(React.createElement(AdminReportModal,{token:'token',initialFilters:{...emptyAnalyticsFilters,departmentId:'1',academicYear:'2025-2026'},options,onClose:()=>{}}));
  assert.equal(adminReportTypes.length,6);for(const type of adminReportTypes)assert(markup.includes(type.label));
  assert(markup.includes('value="1" selected=""'));assert(markup.includes('value="2025-2026" selected=""'));assert(markup.includes('CSV'));assert(markup.includes('PDF'));
});
test('API requests preserve filters, bearer authentication, cancellation and report snapshot identifiers',async()=>{
  const controller=new AbortController();const calls=[];
  global.fetch=async(url,init)=>{calls.push({url,init});return new Response(JSON.stringify({success:true,data:{id:'snapshot'}}),{headers:{'Content-Type':'application/json'}});};
  await service.getAdminAnalytics('token',{...emptyAnalyticsFilters,departmentId:'2',semester:'First semester'},controller.signal);
  assert.match(calls[0].url,/departmentId=2/);assert.match(calls[0].url,/semester=First\+semester/);assert.equal(calls[0].init.signal,controller.signal);assert.equal(calls[0].init.cache,'no-store');assert.equal(calls[0].init.headers.Authorization,'Bearer token');
  await service.generateAdminReport('token',{...emptyAnalyticsFilters,departmentId:'2'},'program');assert.equal(JSON.parse(calls[1].init.body).type,'program');assert.equal(JSON.parse(calls[1].init.body).departmentId,'2');
  await service.exportAdminReport('token','snapshot','pdf');assert.match(calls[2].url,/reports\/snapshot\/export\/pdf/);
  global.fetch=async()=>new Response(JSON.stringify({message:'Invalid program'}),{status:400});await assert.rejects(service.getAdminAnalytics('token',emptyAnalyticsFilters),/Invalid program/);
  await assert.rejects(service.getAdminAnalytics(null,emptyAnalyticsFilters),/sign in/);
});
