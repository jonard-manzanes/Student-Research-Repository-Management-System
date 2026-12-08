const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),ts=require('typescript'),Module=require('node:module');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
require.extensions['.css']=()=>{};
const React=require('react'),router=require('react-router');const {renderToStaticMarkup}=require('react-dom/server');
const resources=require('../src/hooks/useStudentResource.ts'),auth=require('../src/hooks/useAuth.ts');
const {AdminTable,AdminSearch,AdminSelect}=require('../src/components/admin/AdminUI.tsx');const {AdminListPagination}=require('../src/components/admin/AdminListControls.tsx');
const record={id:4,title:'Recorded research',status:'draft',current_version:2,submitted_at:'2026-11-22',created_at:'2026-11-21',adviser_name:'Recorded Adviser',permissions:{canEditDraft:true}};
function walk(node){return !node||typeof node!=='object'?[]:Array.isArray(node)?node.flatMap(walk):[node,...walk(node.props?.children)];}
test('student manuscript table preserves server pagination, filters, sorting and permission-aware icon destinations',()=>{
 const originalLoad=Module._load;Module._load=function(name,...rest){if(name==='react-router')return {...router,useNavigate:()=>()=>{}};return originalLoad.call(this,name,...rest);};
 let Page;try{Page=require('../src/pages/student/My_Manuscript.tsx').default;}finally{Module._load=originalLoad;}
 const service=require('../src/services/manuscriptService.ts');const previous={state:React.useState,effect:React.useEffect,callback:React.useCallback,resource:resources.useStudentResource,auth:auth.useAuth,list:service.getStudentManuscripts};const slots=[];let cursor=0,query;
 React.useState=initial=>{const i=cursor++;if(!(i in slots))slots[i]=initial;return[slots[i],value=>slots[i]=typeof value==='function'?value(slots[i]):value];};React.useEffect=()=>{};React.useCallback=fn=>fn;auth.useAuth=()=>({token:'student-token'});
 service.getStudentManuscripts=(_token,q)=>{query=q;return Promise.resolve();};resources.useStudentResource=load=>{void load(new AbortController().signal);return {data:{items:[record],pagination:{page:query.page,pageSize:query.pageSize,total:35,totalPages:Math.ceil(35/query.pageSize)}}};};
 try {
  const render=(view='manuscripts')=>{cursor=0;return walk(Page({view}));};let nodes=render();const table=()=>nodes.find(n=>n.type===AdminTable).props,pager=()=>nodes.find(n=>n.type===AdminListPagination).props;
  assert.equal(query.pageSize,7);assert.equal(table().columns.length,5);assert.equal(table().rows[0].id,'4');
  pager().onPage(3);nodes=render();assert.equal(query.page,3);
  nodes.find(n=>n.type===AdminSelect && n.props.label==='Status').props.onChange('approved');nodes=render();assert.equal(query.page,1);assert.equal(query.status,'approved');
  pager().onPage(2);nodes=render();nodes.find(n=>n.type===AdminSelect && n.props.label==='Sort by').props.onChange('title');nodes=render();assert.equal(query.page,1);assert.equal(query.sort,'title');
  pager().onPageSize(25);nodes=render();assert.equal(query.pageSize,25);assert.equal(query.page,1);
  nodes.find(n=>n.type===AdminSearch).props.onChange('Actual search');nodes=render();nodes.find(n=>n.type==='form').props.onSubmit({preventDefault(){}});nodes=render();assert.equal(query.search,'Actual search');assert.equal(query.page,1);
  const actions=table().columns.find(c=>c.key==='actions').render(table().rows[0]);assert(actions.props.children[0].props['aria-label']);assert.equal(actions.props.children[1].props.to,'/student/submit?draft=4');
  assert(!table().columns.find(c=>c.key==='actions').render({...table().rows[0],permissions:{canEditDraft:false}}).props.children[1]);
  slots.length=0;nodes=render('revisions');assert.equal(query.status,'revision');assert(!nodes.some(n=>n.type===AdminSelect && n.props.label==='Status'));
 }finally{React.useState=previous.state;React.useEffect=previous.effect;React.useCallback=previous.callback;resources.useStudentResource=previous.resource;auth.useAuth=previous.auth;service.getStudentManuscripts=previous.list;}
});
test('student detail information and histories remain outside hidden tab panels',()=>{
 const {AuthContext}=require('../src/contexts/AuthContextStore.ts');const Detail=require('../src/pages/student/Manuscript_Detail.tsx').default;const original=resources.useStudentResource;
 const manuscript={...record,status:'under_adviser_review',file_name:'study.pdf',abstract:'Recorded abstract',keywords:'actual keyword',department_name:'Computer Studies',program_name:'BSIT',members:[{id:1,first_name:'Actual',last_name:'Author'}],versions:[{id:1,version_number:2,file_name:'study.pdf',status:'submitted',created_at:'2026-11-22'}],reviews:[],revisions:[]};
 resources.useStudentResource=()=>({data:manuscript,isLoading:false,error:'',refresh(){}});
 try{for(const hash of ['#overview','#grammar','#revision-requests']){
  const html=renderToStaticMarkup(React.createElement(router.MemoryRouter,{initialEntries:['/student/manuscripts/4'+hash]},React.createElement(AuthContext.Provider,{value:{token:'student-token'}},React.createElement(router.Routes,null,React.createElement(router.Route,{path:'/student/manuscripts/:id',element:React.createElement(Detail)})))));
  const aside=html.split('<aside class="student-detail-aside">')[1].split('</aside>')[0];assert(aside);assert(!aside.includes('hidden=""'));
  for(const value of ['Manuscript information','Actual Author','Recorded Adviser','Review progress','Research information','Version history','Review History'])assert(aside.includes(value),value);
  assert(!aside.includes('>Approve<'));assert(!aside.includes('Request revisions'));
  assert.equal((html.match(/role="tab"/g)||[]).length,3);assert(!html.includes('undefined'));
 }}finally{resources.useStudentResource=original;}
});
