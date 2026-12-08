const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
require.extensions['.css']=()=>{};
const {buildAnalyticsCsv,analyticsExportSections}=require('../src/utils/analyticsExport.ts');
const data={department:{id:2,name:'Computer Studies'},filters:{programs:[{id:3,name:'BSIT'}]},overview:{totalManuscripts:3,approvalRate:0,revisionRate:null,averageReviewHours:19.7,timedReviews:2},byYear:[{label:'2026',count:3}],byProgram:[{label:'BSIT',count:3}],byDomain:[],byStatus:[{label:'approved',count:1},{label:'archived',count:2}],adviserWorkload:[{id:1,name:'Aira, "Head"',totalManuscripts:3,pendingReviews:1,completedReviews:2,revisionRequests:0,averageReviewHours:null}],usage:{views:8,downloads:2,byMonth:[{label:'2026-12',views:8,downloads:2}],mostViewed:[{label:'=HYPERLINK("unsafe")',count:8}],mostDownloaded:[]}};
test('exports only selected sections and records current department/filter scope',()=>{
 const csv=buildAnalyticsCsv(data,['overview'],{programId:'3',academicYear:'2026-2027',from:'2026-01-01',to:'2026-12-31'},new Date('2026-12-08T00:00:00Z'));
 assert(csv.startsWith('\uFEFF'));for(const value of ['Computer Studies','BSIT','2026-2027','2026-01-01','2026-12-31','2026-12-08T00:00:00.000Z'])assert(csv.includes(value));
 assert(csv.includes('"Approval rate","Percent","0"'));assert(csv.includes('"Revision rate","Percent",""'));
 assert(!csv.includes('Adviser workload'));assert(!csv.includes('Repository usage'));
 assert.throws(()=>buildAnalyticsCsv(data,[],{}),/Select at least one/);
});
test('full exports retain raw counts, correct workflow labels and escaped spreadsheet text',()=>{
 const csv=buildAnalyticsCsv(data,analyticsExportSections.map(s=>s.id),{});
 assert(csv.includes('"Manuscript statuses","Approved","Manuscripts","1"'));
 assert(csv.includes('"Manuscript statuses","Archived","Manuscripts","2"'));
 assert(!csv.includes('Published'));assert(csv.includes('Aira, ""Head""'));
 assert(csv.includes("'=HYPERLINK("));
 assert(csv.includes('"Research domains","No recorded data","Count",""'));
 assert(csv.includes('"Average turnaround (hours)",""'));
 assert(csv.includes('"Monthly usage","2026-12","Views","8"'));
});
test('export modal selection enables downloads only when data and a section are available',()=>{
 const React=require('react');const {AnalyticsExport}=require('../src/components/workspace/AnalyticsExport.tsx');
 const previous=React.useState;const states=[];let cursor=0;
 React.useState=initial=>{const i=cursor++;if(!(i in states))states[i]=initial;return [states[i],value=>states[i]=typeof value==='function'?value(states[i]):value];};
 try {
  const render=value=>{cursor=0;return AnalyticsExport({data:value,query:{}});};
  let node=render(undefined);assert(node.props.children[0].props.disabled);
  node=render(data);node.props.children[0].props.onClick();node=render(data);let modal=node.props.children[1];assert(modal.props.open);
  const fieldset=modal.props.children[1];fieldset.props.children[1].props.children[0].props.onChange({target:{checked:false}});
  modal=render(data).props.children[1];assert(modal.props.footer.props.children[1].props.disabled);
  fieldset.props.children[2][0].props.children[0].props.onChange({target:{checked:true}});
  modal=render(data).props.children[1];assert(!modal.props.footer.props.children[1].props.disabled);
 } finally {React.useState=previous;}
});
