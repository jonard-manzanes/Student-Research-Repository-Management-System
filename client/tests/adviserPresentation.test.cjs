const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
require.extensions['.css']=()=>{};
const React=require('react');
const resources=require('../src/hooks/useStudentResource.ts');
const auth=require('../src/hooks/useAuth.ts');
const {AdminTable,AdminSearch,AdminSelect}=require('../src/components/admin/AdminUI.tsx');
const {AdminListPagination}=require('../src/components/admin/AdminListControls.tsx');
function walk(node){return !node||typeof node!=='object'?[]:Array.isArray(node)?node.flatMap(walk):[node,...walk(node.props?.children)];}
function withPage(Page,data,run){
 const previous={state:React.useState,callback:React.useCallback,effect:React.useEffect,resource:resources.useStudentResource,auth:auth.useAuth};
 const slots=[];let cursor=0;
 React.useState=initial=>{const i=cursor++;if(!(i in slots))slots[i]=initial;return[slots[i],value=>slots[i]=typeof value==='function'?value(slots[i]):value];};
 React.useCallback=callback=>callback;React.useEffect=()=>{};resources.useStudentResource=()=>({data,error:'',isLoading:false,refresh(){}});auth.useAuth=()=>({token:'adviser-token'});
 try{const render=()=>{cursor=0;return walk(Page());};run(render);}finally{React.useState=previous.state;React.useCallback=previous.callback;React.useEffect=previous.effect;resources.useStudentResource=previous.resource;auth.useAuth=previous.auth;}
}
test('adviser reviews coordinate search, program, sorting, page sizes and icon review links',()=>{
 const Page=require('../src/pages/adviser/Manuscript_Reviews.tsx').default;
 const records=Array.from({length:16},(_,i)=>({id:i+1,title:'Study '+String(i+1).padStart(2,'0'),student_name:'Author '+i,program_name:i%2?'BSIT':'BSCS',department_name:'Computer Studies',status:'under_adviser_review',current_version:1,submitted_at:'2026-11-'+String(i+1).padStart(2,'0')}));
 withPage(Page,records,render=>{
  let nodes=render();const table=()=>nodes.find(n=>n.type===AdminTable).props;const pager=()=>nodes.find(n=>n.type===AdminListPagination).props;
  assert.equal(table().rows.length,7);assert.equal(table().rows[0].id,'16');assert.equal(table().columns.length,5);
  pager().onPage(2);nodes=render();assert.equal(pager().pagination.page,2);
  nodes.find(n=>n.type===AdminSelect && n.props.label==='Program').props.onChange('BSIT');nodes=render();assert.equal(pager().pagination.page,1);assert.equal(pager().pagination.total,8);assert(table().rows.every(r=>r.program_name==='BSIT'));
  nodes.find(n=>n.type===AdminSelect && n.props.label==='Sort by').props.onChange('title');nodes=render();assert.equal(table().rows[0].id,'2');
  pager().onPageSize(5);nodes=render();assert.equal(table().rows.length,5);assert.equal(pager().pagination.pageSize,5);
  const action=table().columns.find(c=>c.key==='actions').render(table().rows[0]);assert.equal(action.props.to,'/adviser/reviews/2');assert.equal(action.props.title,'Review manuscript');assert(action.props['aria-label']);assert.equal(action.props.children.props['aria-hidden'],'true');
  nodes.find(n=>n.type===AdminSearch).props.onChange('missing');nodes=render();assert.equal(table().rows.length,0);assert.equal(pager().pagination.total,0);
 });
});
test('advisee table retains only assigned identities and filters before paginating',()=>{
 const Page=require('../src/pages/adviser/My_Advices.tsx').default;
 const students=Array.from({length:15},(_,i)=>({id:i+1,name:'Student '+String(i).padStart(2,'0'),program_name:i%2?'BSIT':'BSCS',department_name:'Computer Studies',manuscripts:[]}));
 students.push({...students[0],id:99,name:'Former Student',is_assigned:false});
 withPage(Page,{students,total:999},render=>{
  let nodes=render();const table=()=>nodes.find(n=>n.type===AdminTable).props;const pager=()=>nodes.find(n=>n.type===AdminListPagination).props;
  assert.equal(pager().pagination.total,15);assert.equal(table().rows.length,7);pager().onPage(3);nodes=render();assert.equal(table().rows.length,1);
  nodes.find(n=>n.type===AdminSelect).props.onChange('BSIT');nodes=render();assert.equal(pager().pagination.page,1);assert.equal(pager().pagination.total,7);
  nodes.find(n=>n.type===AdminSearch).props.onChange('Former');nodes=render();assert.equal(pager().pagination.total,0);
 });
});
test('adviser repository preserves authenticated server filters and repository destinations',async()=>{
 const {renderToStaticMarkup}=require('react-dom/server');const {MemoryRouter}=require('react-router');const {AuthContext}=require('../src/contexts/AuthContextStore.ts');
 const Page=require('../src/pages/adviser/Repository.tsx').default;
 const previous={resource:resources.useStudentResource,fetch:global.fetch};let load;
 const data={items:[{id:'9',title:'Recorded approved research',authors:['Recorded Author'],year:2026,program:'BSIT',department:'Computer Studies',manuscript_status:'approved',approved_at:'2026-11-01'}],filters:{department:['Computer Studies'],program:['BSIT'],year:['2026']},pagination:{page:2,pageSize:5,total:8,totalPages:2}};
 resources.useStudentResource=callback=>{load=callback;return{data,isLoading:false,error:'',refresh(){}};};
 try{
  const html=renderToStaticMarkup(React.createElement(MemoryRouter,{initialEntries:['/adviser/repository?q=Recorded&department=Computer%20Studies&program=BSIT&year=2026&page=2&pageSize=5']},React.createElement(AuthContext.Provider,{value:{token:'adviser-token'}},React.createElement(Page))));
  for(const text of ['Research List','Academic Unit','Recorded Author','href="/adviser/repository/9"','>Approved</span>','Rows per page','aria-label="View research: Recorded approved research"'])assert(html.includes(text),text);
  assert(!html.includes('>Published</span>'));assert.equal((html.match(/<th /g)||[]).length,5);
  const controller=new AbortController();global.fetch=async(url,options)=>{const parsed=new URL(url);assert.equal(parsed.pathname,'/api/student/repository');assert.equal(parsed.searchParams.get('page'),'2');assert.equal(parsed.searchParams.get('pageSize'),'5');assert.equal(parsed.searchParams.get('department'),'Computer Studies');assert.equal(parsed.searchParams.get('program'),'BSIT');assert.equal(parsed.searchParams.get('year'),'2026');assert.equal(parsed.searchParams.get('search'),'Recorded');assert.equal(options.headers.Authorization,'Bearer adviser-token');assert.equal(options.signal,controller.signal);return new Response(JSON.stringify({success:true,data}));};
  await load(controller.signal);
 }finally{resources.useStudentResource=previous.resource;global.fetch=previous.fetch;}
});

test('adviser detail tabs keep actions, manuscript information and history outside hidden panels',()=>{
 const Module=require('node:module'),originalLoad=Module._load;
 Module._load=function(request,...args){const result=originalLoad.call(this,request,...args);return request==='react-router'?{...result,useParams:()=>({id:'101'})}:result;};
 let Page;try{Page=require('../src/pages/adviser/Review_Manuscript.tsx').default;}finally{Module._load=originalLoad;}
 const {ManuscriptDetailTabs}=require('../src/components/workspace/ManuscriptDetailTabs.tsx');
 const previous={state:React.useState,effect:React.useEffect,auth:auth.useAuth};
 const slots=[{id:101,student_id:2,title:'Stored study',status:'under_adviser_review',current_version:1,members:[{id:2,first_name:'Stored',last_name:'Author'}],reviews:[],versions:[],abstract:'Stored abstract',keywords:'education',program_name:'Recorded Program',department_name:'Recorded Department'},'',false];let cursor=0;
 React.useState=initial=>{const i=cursor++;if(!(i in slots))slots[i]=initial;return[slots[i],value=>slots[i]=typeof value==='function'?value(slots[i]):value];};React.useEffect=()=>{};auth.useAuth=()=>({token:'adviser-token'});
 try{
  const tree=Page();const tabs=walk(tree).find(n=>n.type===ManuscriptDetailTabs);assert(tabs);
  assert.equal(tabs.props.aside.type,'aside');const nodes=walk(tabs.props.aside);
  for(const title of ['Review actions','Manuscript Information','Review History','Version history'])assert(nodes.some(n=>n.type==='h2' && n.props.children===title),title);
  for(const label of ['Abstract','Keywords','Members','Adviser','Program','Department','Submitted date'])assert(nodes.some(n=>(n.type==='dt' || n.type==='h3') && n.props.children===label),label);
  assert(nodes.some(n=>n.props.children==='Approve'));assert(nodes.some(n=>n.props.children==='Request revisions'));
  assert(!walk(tabs.props.overview).some(n=>n.type==='aside'));
  assert.equal(tabs.props.similarity.props.children[0].props.children,'Internal Repository Similarity');assert.equal(tabs.props.grammar.props.children[0].props.children,'Grammar Check');
 }finally{React.useState=previous.state;React.useEffect=previous.effect;auth.useAuth=previous.auth;}
});
