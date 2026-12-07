const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
for(const ext of ['.ts','.tsx']) require.extensions[ext]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,filename);
require.extensions['.css']=()=>{};
const React=require('react');
const auth=require('../src/hooks/useAuth.ts');
const resources=require('../src/hooks/useStudentResource.ts');
const {AdminTable,AdminSelect,AdminSearch}=require('../src/components/admin/AdminUI.tsx');
const {AdminListPagination,AdminSummaryFilters}=require('../src/components/admin/AdminListControls.tsx');
const {Button}=require('../src/components/ui.tsx');
const pages={users:require('../src/pages/administrator/User_Management.tsx').default,qr:require('../src/pages/administrator/QR_Verification.tsx').default,logs:require('../src/pages/administrator/Activity_Logs.tsx').default};
const users=Array.from({length:35},(_,i)=>({id:String(i+1),firstName:'Person '+String(i+1).padStart(2,'0'),lastName:'User',email:'user'+i+'@example.test',role:i%2?'adviser':'student',status:i%2?'Inactive':'Active',departmentId:String(i%2+1),programId:null,createdAt:'2026-01-'+String(i%28+1).padStart(2,'0')}));
const records=users.map((u,i)=>({id:i+1,title:'Research '+String(i+1).padStart(2,'0'),authors:[u.firstName],status:'archived',source_type:'historical_import',historical_qr_available:i%2?0:1,verification_id:'qr-'+i,department_id:i%2+1,department:'Department',program:'Program',created_at:u.createdAt,imported_at:u.createdAt}));
const logs=users.map((u,i)=>({id:u.id,timestamp:u.createdAt,userName:u.firstName,role:u.role,action:i%2?'login':'logout',targetLabel:'Record '+i,details:'Activity details'}));
for(const kind of Object.keys(pages)) test(kind+' list keeps filters, sorting, page resets and row actions',()=>{
 const saved={state:React.useState,callback:React.useCallback,memo:React.useMemo,effect:React.useEffect,auth:auth.useAuth,resource:resources.useStudentResource};
 const states=[];let index=0,nodes;
 React.useState=initial=>{const slot=index++;if(!(slot in states))states[slot]=initial;return [states[slot],value=>states[slot]=typeof value==='function'?value(states[slot]):value];};
 React.useCallback=fn=>fn;React.useMemo=fn=>fn();React.useEffect=()=>{};auth.useAuth=()=>({token:'admin'});
 const data={users,records,logs,departments:[{id:kind==='users'?'1':1,name:'Department'}],programs:[]};
 const resource={data,isLoading:false,error:'',refresh(){}};resources.useStudentResource=()=>resource;
 const walk=node=>!node||typeof node!=='object'?[]:Array.isArray(node)?node.flatMap(walk):[node,...walk(node.props?.children)];
 const render=()=>{index=0;nodes=walk(pages[kind]());};
 const find=(type,predicate=()=>true)=>nodes.find(n=>n.type===type&&predicate(n.props));
 const table=()=>find(AdminTable).props;
 const pagination=()=>find(AdminListPagination).props;
 const change=(id,value)=>{find(AdminSelect,p=>p.id===id).props.onChange(value);render();};
 const clear=()=>{find(Button,p=>p.children==='Clear filters').props.onClick();render();};
 try{
  render();assert.equal(nodes.filter(n=>n.type===AdminListPagination).length,1);assert.equal(table().rows.length,7);assert.equal(pagination().pagination.total,35);
  pagination().onPage(3);render();assert.equal(pagination().pagination.page,3);
  find(AdminSearch).props.onChange(kind==='qr'?'Research 01':'Person 01');render();assert.equal(table().rows.length,1);assert.equal(pagination().pagination.page,1);
  clear();pagination().onPage(2);render();change(kind+'-sort',kind==='users'?'name':kind==='qr'?'title':'oldest');assert.equal(pagination().pagination.page,1);
  pagination().onPageSize(5);render();assert.equal(table().rows.length,5);assert.equal(pagination().pagination.page,1);
  find(AdminSummaryFilters).props.onChange(kind==='qr'?'Not issued':'student');render();assert.equal(pagination().pagination.total,kind==='qr'?17:18);
  assert(table().rows.every(row=>kind==='qr'?row.qrStatus==='Not issued':row.role==='student'));
  clear();if(kind==='qr'){change('qr-source','student_submission');assert.equal(table().rows.length,0);clear();change('qr-department','1');assert(table().rows.every(row=>row.department_id===1));clear();}
  if(kind==='users'){change('users-status','Inactive');assert(table().rows.every(row=>row.status==='Inactive'));clear();}
  if(kind==='logs'){change('logs-action','login');assert(table().rows.every(row=>row.action==='login'));clear();const from=find('input',p=>p.id==='logs-from');from.props.onChange({target:{value:'2026-01-15'}});render();assert(table().rows.every(row=>row.timestamp>='2026-01-15'));clear();}
  table().onRowClick(table().rows[0]);render();assert(nodes.some(n=>kind==='users'?n.props?.user?.id:kind==='qr'?n.props?.id:n.props?.title==='Log details'));
  pagination().onPageSize(50);render();assert.equal(table().rows.length,35);
  find(AdminSearch).props.onChange('nothing matches');render();assert.equal(table().rows.length,0);assert.match(table().empty,/match/);
  resource.data=null;resource.isLoading=true;render();assert(nodes.some(n=>n.props?.label?.startsWith('Loading')));
  resource.isLoading=false;resource.error='Network failed';render();assert(nodes.some(n=>n.props?.description==='Network failed'));
 }finally{React.useState=saved.state;React.useCallback=saved.callback;React.useMemo=saved.memo;React.useEffect=saved.effect;auth.useAuth=saved.auth;resources.useStudentResource=saved.resource;}
});

test('shared pagination bounds, numbered pages, record range and page sizes',()=>{
 const walk=node=>!node||typeof node!=='object'?[]:Array.isArray(node)?node.flatMap(walk):[node,...walk(node.props?.children)];
 let selected,size;
 const render=(page,total=35)=>walk(AdminListPagination({id:'test',noun:'events',pagination:{page,pageSize:7,total,totalPages:Math.max(1,Math.ceil(total/7))},onPage:value=>selected=value,onPageSize:value=>size=value}));
 let nodes=render(1);assert.equal(nodes.find(n=>n.props?.children==='Previous').props.disabled,true);
 nodes.find(n=>n.type===Button&&n.props.children==='Next').props.onClick();assert.equal(selected,2);
 assert.equal(nodes.find(n=>n.props?.['aria-current']==='page').props.children,1);
 const select=nodes.find(n=>n.type===AdminSelect);assert.deepEqual(select.props.options.map(o=>o.value),['5','7','10','25','50']);select.props.onChange('25');assert.equal(size,25);
 nodes=render(5);assert.equal(nodes.find(n=>n.props?.children==='Next').props.disabled,true);
 nodes=render(1,0);assert.equal(nodes.some(n=>n.type==='nav'),false);
});
