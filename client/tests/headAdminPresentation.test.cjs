const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
require.extensions['.css']=()=>{};
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {MemoryRouter}=require('react-router');
const {HeadManuscriptCollection}=require('../src/components/workspace/HeadManuscriptCollection.tsx');
const {navigationConfig}=require('../src/config/navigation.ts');
const {HeadPaginationControls}=require('../src/components/workspace/HeadUI.tsx');
const {AdminListPagination}=require('../src/components/admin/AdminListControls.tsx');
const item={id:4,title:'Actual department research',members:[{first_name:'First',last_name:'Author'}],department_name:'Recorded Department',program_name:'Recorded Program',research_year:2025,status:'approved',submitted_at:'2025-01-01',approved_at:'2025-12-01',permissions:{canReview:false}};
const data={items:[item],pagination:{page:1,pageSize:7,total:35,totalPages:5},filters:{programs:[{id:1,name:'Recorded Program'}],years:[2025],statuses:['approved','under_department_head_review']}};
const render=props=>renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(HeadManuscriptCollection,{resource:{data},query:{status:'all'},update(){},clear(){},separateSections:true,...props})));
test('head tables reuse admin layout without changing review or repository destinations',()=>{
 const html=render({});
 for(const label of ['Manuscript List','Research Title','Academic Unit','Status','Submitted','Actions','First Author','Recorded Department','Recorded Program','2025','Rows per page','Showing 1–7 of 35 manuscripts'])assert(html.includes(label),label);
 assert.equal((html.match(/<th /g)||[]).length,5);
 assert(html.includes('href="/head/manuscripts/4"'));assert(html.includes('>Approved</span>'));assert(!html.includes('>Published</span>'));
 assert(html.includes('aria-label="Page 5"'));assert(html.includes('admin-table'));
 const review=render({resource:{data:{...data,items:[{...item,status:'under_department_head_review',permissions:{canReview:true}}]}}});
 assert(review.includes('aria-label="Review: Actual department research"'));assert(review.includes('head-table-icon-action'));assert(review.includes('<svg'));assert(review.includes('Department Head Review'));
 const repository=render({repository:true,resource:{data:{...data,items:[{...item,permissions:{canReview:true}}]}}});
 assert(repository.includes('Research List'));assert(repository.includes('href="/head/repository/4"'));assert(repository.includes('aria-label="View details: Actual department research"'));assert(repository.includes('title="View details"'));
});
test('head loading, failure and no-results states remain distinct',()=>{
 assert(render({resource:{isLoading:true}}).includes('Loading department information'));
 assert(render({resource:{error:'Network failure',onRetry(){}}}).includes('Network failure'));
 const empty=render({query:{status:'all',search:'missing'},resource:{data:{...data,items:[],pagination:{page:1,pageSize:7,total:0,totalPages:1}}}});
 assert(empty.includes('No manuscripts match'));assert(empty.includes('Showing 0–0 of 0 manuscripts'));assert(!empty.includes('manuscripts pagination'));
});
test('Reports is absent from head navigation while existing workspace links remain',()=>{
 const links=navigationConfig.department_head.items;
 assert(!links.some(item=>item.to==='/head/reports'));
 for(const path of ['/head/manuscripts','/head/advisers','/head/enrollment','/head/repository','/head/analytics','/head/profile'])assert(links.some(item=>item.to===path),path);
});
test('head pagination delegates page and size changes to the admin component',()=>{
 let page,size;
 const node=HeadPaginationControls({pagination:data.pagination,onPage:value=>page=value,onPageSize:value=>size=value});
 assert.equal(node.type,AdminListPagination);node.props.onPage(3);node.props.onPageSize(25);assert.equal(page,3);assert.equal(size,25);
});

test('adviser search, presence, sorting, page sizes and detail actions stay coordinated',()=>{
 const auth=require('../src/hooks/useAuth.ts'),resources=require('../src/hooks/useHeadResource.ts');
 const {AdminTable,AdminSearch,AdminSelect}=require('../src/components/admin/AdminUI.tsx');
 const {Modal}=require('../src/components/ui.tsx');
 const Page=require('../src/pages/department_head/Advisers.tsx').default;
 const previous={state:React.useState,callback:React.useCallback,auth:auth.useAuth,resource:resources.useHeadResource};
 const advisers=Array.from({length:15},(_,i)=>({id:i+1,name:'Staff '+String(i+1).padStart(2,'0'),assignedStudents:2,totalManuscripts:i,pendingReviews:i,revisionRequests:0,online:i%2===0,oldestPendingReviewAt:null}));
 const states=[];let index=0,nodes;
 React.useState=initial=>{const slot=index++;if(!(slot in states))states[slot]=initial;return [states[slot],value=>states[slot]=typeof value==='function'?value(states[slot]):value];};
 React.useCallback=fn=>fn;auth.useAuth=()=>({token:'head-token'});resources.useHeadResource=()=>({data:{department:{id:1,name:'Recorded Department'},adviserWorkload:advisers},onRetry(){}});
 const walk=node=>!node||typeof node!=='object'?[]:Array.isArray(node)?node.flatMap(walk):[node,...walk(node.props?.children)];
 const render=()=>{index=0;nodes=walk(Page({}));};
 const find=(type,predicate=()=>true)=>nodes.find(node=>node.type===type&&predicate(node.props));
 const table=()=>find(AdminTable).props,footer=()=>find(AdminListPagination).props;
 try{
  render();assert.equal(table().rows.length,7);
  footer().onPage(2);render();assert.equal(footer().pagination.page,2);
  find(AdminSearch).props.onChange('Staff 01');render();assert.equal(table().rows.length,1);assert.equal(footer().pagination.page,1);
  find(AdminSearch).props.onChange('');find(AdminSelect,p=>p.id==='head-adviser-status').props.onChange('online');render();assert(table().rows.every(row=>row.online));
  find(AdminSelect,p=>p.id==='head-adviser-sort').props.onChange('pending');render();assert.equal(table().rows[0].pendingReviews,14);
  footer().onPageSize(50);render();assert.equal(table().rows.length,8);
  table().onRowClick(table().rows[0]);render();assert(find(Modal,p=>p.title==='Adviser details').props.open);
  const actions=table().columns.find(column=>column.key==='actions').render(table().rows[0]);actions.props.children[1].props.onClick();render();assert(find(Modal,p=>p.title==='Remove adviser').props.open);
  assert.equal(advisers[0].id,1,'server record order is not mutated');
 }finally{React.useState=previous.state;React.useCallback=previous.callback;auth.useAuth=previous.auth;resources.useHeadResource=previous.resource;}
});

test('enrollment pagination exposes only API-supported sizes in the shared footer',()=>{
 const html=renderToStaticMarkup(React.createElement(AdminListPagination,{id:'enrollment',noun:'students',pagination:{page:1,pageSize:10,total:12,totalPages:2},pageSizes:[5,10,20],onPage(){},onPageSize(){}}));
 assert(html.includes('Rows per page'));assert(html.includes('Showing 1\u201310 of 12 students'));
 for(const size of [5,10,20])assert(html.includes('value="'+size+'"'));
 assert(!html.includes('value="7"'));assert(!html.includes('value="50"'));
});
test('analytics workload retains every metric in the responsive admin table',()=>{
 const {AdviserAnalyticsTable}=require('../src/components/workspace/DepartmentAnalyticsSections.tsx');
 const html=renderToStaticMarkup(React.createElement(AdviserAnalyticsTable,{rows:[{id:1,name:'Recorded Adviser',totalManuscripts:12,pendingReviews:3,completedReviews:9,revisionRequests:2,averageReviewHours:48}]}));
 for(const label of ['Recorded Adviser','Assigned Manuscripts','Pending Reviews','Completed Reviews','Revision Requests','Average Turnaround','2.0 days','Sort by','Order','admin-table','data-label="Adviser"'])assert(html.includes(label),label);
});

test('dashboard attention identifies authors and academic context while preserving the details link',()=>{
 const {AuthContext}=require('../src/contexts/AuthContextStore.ts');
 const Dashboard=require('../src/pages/department_head/Dashboard.tsx').default;
 const renderDashboard=record=>renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(AuthContext.Provider,{value:{token:'head-token'}},React.createElement(Dashboard,{resource:{data:{summary:{activeManuscripts:1,pendingFinalReviews:1,approvedManuscripts:0},attention:[record],activity:[],unreadCount:0}}}))));
 const html=renderDashboard({...item,status:'under_department_head_review',adviser_name:'Recorded Adviser'});
 for(const label of ['Actual department research','Authors:','First Author','Adviser','Recorded Adviser','Submitted','Department Head Review','href="/head/manuscripts/4"'])assert(html.includes(label),label);
 assert(!html.includes('head-title-clamp'));assert(!html.includes('<dt>Program</dt>'));assert(!html.includes('Recorded Program'));
 const missing=renderDashboard({...item,members:[],program_name:null,adviser_name:null,submitted_at:null});
 assert(missing.includes('Authors:'));assert(!missing.includes('undefined'));assert(!missing.includes('Invalid Date'));
});

test('manuscript tabs switch by click and keyboard, load tools on demand and retain opened panels',()=>{
 const {ManuscriptDetailTabs}=require('../src/components/workspace/ManuscriptDetailTabs.tsx');
 const previous={state:React.useState,id:React.useId,ref:React.useRef};
 const states=[];let cursor=0;
 React.useState=initial=>{const i=cursor++;if(!(i in states))states[i]=initial;return [states[i],value=>states[i]=typeof value==='function'?value(states[i]):value];};
 React.useId=()=> 'detail-test';React.useRef=()=>({current:[]});
 try {
  const render=()=>{cursor=0;return ManuscriptDetailTabs({overview:'PDF and review actions',similarity:'Saved similarity results',grammar:'Saved grammar results',aside:'Persistent review actions and manuscript information'});};
  const tabs=node=>node.props.children[0].props.children;
  const panels=node=>node.props.children[1].props.children[0].props.children;
  let node=render();assert.equal(tabs(node)[0].props['aria-selected'],true);assert.equal(panels(node)[1].props.children,null);
  tabs(node)[1].props.onClick();node=render();assert.equal(tabs(node)[1].props['aria-selected'],true);assert.equal(panels(node)[0].props.hidden,true);assert.equal(panels(node)[1].props.children,'Saved similarity results');assert.equal(node.props.children[1].props.children[1],'Persistent review actions and manuscript information');
  let prevented=false;tabs(node)[1].props.onKeyDown({key:'ArrowRight',preventDefault(){prevented=true;}});node=render();assert(prevented);assert.equal(tabs(node)[2].props['aria-selected'],true);assert.equal(panels(node)[1].props.children,'Saved similarity results');
  tabs(node)[2].props.onKeyDown({key:'Home',preventDefault(){}});node=render();assert.equal(tabs(node)[0].props.tabIndex,0);assert.equal(panels(node)[2].props.children,'Saved grammar results');
  for(let i=0;i<3;i++)assert.equal(tabs(node)[i].props['aria-controls'],panels(node)[i].props.id);
 } finally {React.useState=previous.state;React.useId=previous.id;React.useRef=previous.ref;}
});
