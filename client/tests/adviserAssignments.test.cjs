const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts','.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText,filename);
require.extensions['.css'] = () => {};
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const auth = require('../src/hooks/useAuth.ts');
const resources = require('../src/hooks/useStudentResource.ts');
const assignmentHook = require('../src/hooks/useAdviserAssignment.ts');
const api = require('../src/services/adviserAssignmentService.ts');
const notifications = require('../src/services/notificationService.ts');
const { StudentAdviserDetails, StudentAdviserPanel, AdviserJoinForm, StudentAdviserAction } = require('../src/components/student/StudentAdviser.tsx');
const { AdviserAssignmentManagement } = require('../src/components/workspace/AdviserAssignmentManagement.tsx');
const { HeadAdviserAssignments } = require('../src/components/workspace/HeadAdviserAssignments.tsx');
const Profile = require('../src/pages/student/Profile.tsx').default;
const assigned = { status:'assigned',canSubmit:true,request:null,assignment:{id:7,student_id:1,adviser_id:11,adviser_name:'Approved Adviser',department_name:'Engineering'} };
const pending = {status:'pending',canSubmit:false,assignment:null,request:{id:5,adviser_name:'Requested Adviser',department_name:'Engineering',created_at:'2026-10-13'}};
const unassigned = {status:'unassigned',canSubmit:false,assignment:null,request:null};

function withAuth(run) {
  const original = auth.useAuth;
  auth.useAuth = () => ({token:'fixture-token',user:{id:1,first_name:'Actual',last_name:'Student',email:'actual@evsu.edu.ph'}});
  try { const result=run(); if(result?.then)return result.finally(()=>{auth.useAuth=original;}); auth.useAuth=original; return result; }
  catch(error) {auth.useAuth=original;throw error;}
}
function find(tree,predicate) {
  if(!React.isValidElement(tree))return;
  if(predicate(tree))return tree;
  for(const child of React.Children.toArray(tree.props.children)){const match=find(child,predicate);if(match)return match;}
}
function withHooks(Component,initial,run) {
  const originals={state:React.useState,ref:React.useRef,effect:React.useEffect,callback:React.useCallback};
  const state=[...initial],refs=[];let index=0,refIndex=0;
  React.useState=value=>{const slot=index++;if(!(slot in state))state[slot]=typeof value==='function'?value():value;return[state[slot],update=>{state[slot]=typeof update==='function'?update(state[slot]):update;}];};
  React.useRef=value=>{const slot=refIndex++;return refs[slot]||(refs[slot]={current:value});};
  React.useEffect=()=>{};React.useCallback=callback=>callback;
  const render=()=>{index=0;refIndex=0;return Component({});};
  const restore=()=>{React.useState=originals.state;React.useRef=originals.ref;React.useEffect=originals.effect;React.useCallback=originals.callback;};
  try{const result=run(render,state);if(result?.then)return result.finally(restore);restore();return result;}catch(error){restore();throw error;}
}

test('dashboard adviser panel renders unassigned, pending, approved, rejected and unavailable states without duplicate join forms', () => withAuth(() => {
  for(const data of [unassigned,pending,assigned,{...unassigned,status:'rejected'}]) {
    const markup=renderToStaticMarkup(React.createElement(StudentAdviserDetails,{data}));
    if(data.status==='assigned'){assert.match(markup,/Approved Adviser/);assert.doesNotMatch(markup,/Adviser Join Code/);}
    else if(data.status==='pending'){assert.match(markup,/Pending Approval/);assert.match(markup,/Requested Adviser/);assert.doesNotMatch(markup,/Adviser Join Code/);}
    else{assert.match(markup,/Adviser Join Code/);assert.match(markup,/Join Adviser/);if(data.status==='rejected')assert.match(markup,/previous request was rejected/);}
  }
  const original=assignmentHook.useAdviserAssignment;
  assignmentHook.useAdviserAssignment=()=>({data:null,error:'Assignment unavailable',refresh(){}});
  try{const markup=renderToStaticMarkup(React.createElement(StudentAdviserPanel));assert.match(markup,/Assignment unavailable/);assert.match(markup,/Try again/);assert.doesNotMatch(markup,/Adviser Join Code/);}
  finally{assignmentHook.useAdviserAssignment=original;}
}));

test('student adviser button is contextual and its modal matches every assignment state', () => withAuth(() => {
  const original=assignmentHook.useAdviserAssignment;
  const cases=[
    [unassigned,'Join Adviser','Join Adviser',/Adviser Join Code/,/Assigned|Pending Approval/],
    [{...unassigned,status:'rejected'},'Join Adviser','Join Adviser',/previous request was rejected[\s\S]*Adviser Join Code/,/Pending Approval/],
    [pending,'Pending Approval','Adviser Request',/Requested Adviser[\s\S]*Pending Approval[\s\S]*Engineering/,/Adviser Join Code/],
    [assigned,'View Adviser','Adviser',/Approved Adviser[\s\S]*Assigned[\s\S]*Engineering/,/Adviser Join Code/],
  ];
  try{
    for(const [data,button,title,shown,hidden] of cases){
      assignmentHook.useAdviserAssignment=()=>({data,error:'',refresh(){}});
      const closed=renderToStaticMarkup(React.createElement(StudentAdviserAction));
      assert.match(closed,new RegExp('>'+button+'</button>'));
      assert.doesNotMatch(closed,/Adviser Join Code|Approved Adviser|Requested Adviser/); // Details only appear in the modal.
      let body;
      withHooks(StudentAdviserAction,[true],render=>{
        const modal=find(render(),node=>node.props.title===title);
        assert.equal(modal.props.open,true);body=modal.props.children;
      });
      const markup=renderToStaticMarkup(body);
      assert.match(markup,shown);assert.doesNotMatch(markup,hidden);
    }
    assignmentHook.useAdviserAssignment=()=>({data:null,error:'',refresh(){}});
    assert.match(renderToStaticMarkup(React.createElement(StudentAdviserAction)),/disabled=""[^>]*>Loading adviser…/);
  }finally{assignmentHook.useAdviserAssignment=original;}
}));

test('profile mirrors mobile: adviser and head presence when assigned, request name when pending, join button otherwise', () => withAuth(() => {
  const original=resources.useStudentResource, originalHook=assignmentHook.useAdviserAssignment;
  try{
    for(const status of [{...assigned,assignment:{...assigned.assignment,adviser_online:true},department_heads:[{id:3,name:'Head Person',online:false}]},pending,unassigned]) {
      resources.useStudentResource=()=>({data:{student:{id:1,program_id:1,department_id:1},programs:[{id:1,name:'Registered Program'}],departments:[{id:1,name:'Engineering'}],adviserAssignment:status},isLoading:false,error:'',refresh(){}});
      assignmentHook.useAdviserAssignment=()=>({data:status,error:'',refresh(){}});
      const markup=renderToStaticMarkup(React.createElement(Profile));
      assert.match(markup,/Registered Program/);
      if(status.status==='assigned'){
        for(const text of ['Approved Adviser','Online','Department Head','Head Person','Offline'])assert(markup.includes(text),text);
        assert.doesNotMatch(markup,/Adviser Assignment Status|Join Adviser/);
      } else {
        assert.match(markup,/Adviser Assignment Status/);
        if(status.status==='pending'){assert(markup.includes('Requested Adviser (Pending Approval)'));assert.doesNotMatch(markup,/Join Adviser/);}
        else {assert(markup.includes('Not Assigned'));assert.match(markup,/Join Adviser/);}
      }
    }
  }finally{resources.useStudentResource=original;assignmentHook.useAdviserAssignment=originalHook;}
}));

test('join form guards repeated clicks, preserves invalid input and allows retry after a failed request', async () => withAuth(async () => {
  const original=api.requestAdviser,originalNotice=notifications.showNotification;
  const notices=[];notifications.showNotification=(kind,message)=>notices.push({kind,message});
  let complete,calls=0;api.requestAdviser=()=>{calls++;return new Promise(resolve=>{complete=resolve;});};
  try{
    await withHooks(AdviserJoinForm,['ADV-AABBCCDDEEFF0011',false,false,''],async render=>{
      const button=find(render(),node=>node.props.children==='Join Adviser');
      const first=button.props.onClick();button.props.onClick();
      assert.equal(calls,1);assert.equal(find(render(),node=>node.props.children==='Requesting…').props.disabled,true);
      complete(pending);await first;await Promise.resolve();
      assert.match(find(render(),node=>node.props.role==='status').props.children,/Awaiting adviser approval/);
      assert.equal(notices.filter(item=>item.kind==='success').length,1);
    });
    api.requestAdviser=async()=>{throw new Error('Expired code');};
    await withHooks(AdviserJoinForm,['ADV-AABBCCDDEEFF0011',false,false,''],async render=>{
      find(render(),node=>node.props.children==='Join Adviser').props.onClick();await new Promise(resolve=>setImmediate(resolve));
      assert.equal(find(render(),node=>node.props.id==='adviser-join-code').props.value,'ADV-AABBCCDDEEFF0011');
      assert.equal(find(render(),node=>node.props.children==='Join Adviser').props.disabled,false);
      assert.equal(find(render(),node=>node.props.role==='alert').props.children,'Expired code');
    });
  }finally{api.requestAdviser=original;notifications.showNotification=originalNotice;}
}));

test('adviser management opens and closes a modal with Copy Code beside the code', () => withAuth(() => {
  const original=resources.useStudentResource;
  resources.useStudentResource=()=>({data:{code:{id:1,code:'ADV-AABBCCDDEEFF0011',expires_at:null},pendingRequests:[{id:1,student_name:'Pending Student',program_name:'Engineering B',created_at:'2026-10-13'}]},error:'',refresh(){}});
  try{
    const markup=renderToStaticMarkup(React.createElement(AdviserAssignmentManagement));
    for(const text of ['Join Code','Pending Requests (1)'])assert(markup.includes(text));
    assert.doesNotMatch(markup,/ADV-AABBCCDDEEFF0011/); // Code is revealed only in the modal.
    assert.doesNotMatch(markup,/Pending Student/); // Requests are revealed only in their modal.
    withHooks(AdviserAssignmentManagement,[true,'',false,null],render=>{
      const content=find(render(),node=>node.props.id==='adviser-code-content');assert(content);
      assert.equal(find(render(),node=>node.props.title==='Adviser Join Code').props.open,true);
      assert.equal(find(render(),node=>node.props.title==='Adviser Join Code').props.footer,undefined);
      const settings=find(content,node=>node.type==='details');
      assert.equal(settings.props.open,undefined);
      const settingsRow=find(settings,node=>node.props.className==='assignment-code-settings-row');
      assert(find(settingsRow,node=>node.props.id==='code-expiry'));
      assert(find(settingsRow,node=>node.props.children==='Regenerate Code'));
      assert(find(settingsRow,node=>node.props.children==='Revoke Code'));
      for(const action of ['Copy Code','Regenerate Code','Revoke Code'])assert(find(content,node=>node.props.children===action));
      const row=find(content,node=>node.props.className==='assignment-code-row');
      assert(find(row,node=>node.props.children==='ADV-AABBCCDDEEFF0011'));
      assert(find(row,node=>node.props.children==='Copy Code'));
      find(render(),node=>node.props.title==='Adviser Join Code').props.onClose();
      assert.equal(find(render(),node=>node.props.title==='Adviser Join Code').props.open,false);
    });
    withHooks(AdviserAssignmentManagement,[false,'',false,null,true],render=>{
      const modal=find(render(),node=>node.props.title==='Pending Requests');
      assert.equal(modal.props.open,true);
      const markup=renderToStaticMarkup(modal.props.children);
      for(const text of ['Pending Student','Engineering B','Approve','Reject'])assert(markup.includes(text));
      modal.props.onClose();
      assert.equal(find(render(),node=>node.props.title==='Pending Requests').props.open,false);
    });
  }finally{resources.useStudentResource=original;}
}));

test('head reassignment cannot save active manuscripts without explicit acknowledgment and submits retained review IDs', async () => withAuth(async () => {
  const original=resources.useStudentResource,originalSave=api.changeStudentAdviser,originalNotice=notifications.showNotification;
  resources.useStudentResource=()=>({data:{advisers:[{id:11,name:'Old Adviser'},{id:12,name:'New Adviser'}],students:[],pendingRequests:[]},error:'',refresh(){}});
  notifications.showNotification=()=>{};let captured;
  api.changeStudentAdviser=async(token,id,input)=>{captured={token,id,input};return assigned;};
  const detail={assignment:assigned.assignment,activeManuscripts:[{id:44,title:'Existing Research',status:'under_adviser_review',adviser_id:11}]};
  try{
    await withHooks(HeadAdviserAssignments,['all','',{id:1,name:'Actual Student'},detail,'12','An approved department reassignment.',false,false,''],async render=>{
      const footer=()=>find(render(),node=>node.props.open===true).props.footer;
      assert.equal(find(footer(),node=>node.props.children==='Save assignment').props.disabled,true);
      find(render(),node=>node.props.type==='checkbox').props.onChange({target:{checked:true}});
      const save=find(footer(),node=>node.props.children==='Save assignment');assert.equal(save.props.disabled,false);
      save.props.onClick();await new Promise(resolve=>setImmediate(resolve));
      assert.deepEqual(captured,{token:'fixture-token',id:1,input:{adviserId:12,expectedAssignmentId:7,reason:'An approved department reassignment.',reviewHandling:'retain-existing',acknowledgedManuscriptIds:[44]}});
    });
  }finally{resources.useStudentResource=original;api.changeStudentAdviser=originalSave;notifications.showNotification=originalNotice;}
}));

test('assignment services use bearer identity, cancellable uncached reads and publish refresh events only after successful writes', async () => {
  const originalFetch=global.fetch,originalWindow=global.window;
  const calls=[],events=[];global.window={dispatchEvent:event=>events.push(event.type)};
  global.fetch=async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify({success:true,data:pending}),{status:200});};
  try{
    const abort=new AbortController();await api.getStudentAdviser('token',abort.signal);
    assert.equal(calls[0].options.headers.Authorization,'Bearer token');assert.equal(calls[0].options.signal,abort.signal);assert.equal(calls[0].options.cache,'no-store');
    await api.requestAdviser('token',' adv-aabbccddeeff0011 ');
    assert.deepEqual(JSON.parse(calls[1].options.body),{code:'ADV-AABBCCDDEEFF0011'});
    assert.deepEqual(events,['adviser-assignments-changed','manuscripts-changed']);
    global.fetch=async()=>new Response(JSON.stringify({success:false,message:'Too many attempts'}),{status:429});
    await assert.rejects(api.requestAdviser('token','ADV-AABBCCDDEEFF0011'),/Too many/);assert.equal(events.length,2);
    await assert.rejects(api.getStudentAdviser(null),/sign in/);
  }finally{global.fetch=originalFetch;global.window=originalWindow;}
});

test('assignment controls retain responsive wrapping for desktop/tablet rows and small-screen stacked requests', () => {
  const css=fs.readFileSync(require('node:path').join(__dirname,'../src/components/student/adviser-assignment.css'),'utf8');
  assert.match(css,/\.assignment-join-form\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(css,/@media\s*\(max-width:\s*600px\)/);
  assert.match(css,/\.assignment-request\s*\{[^}]*flex-direction:\s*column/);
  assert.match(css,/\.assignment-code\s*\{[^}]*overflow-wrap:\s*anywhere/);
});

test('assigned adviser shows the online dot only while signed in, with the Assigned badge after the name', () => withAuth(() => {
  const render=(active,online=true)=>renderToStaticMarkup(React.createElement(StudentAdviserDetails,{data:{...assigned,assignment:{...assigned.assignment,adviser_active:active,adviser_online:online}}}));
  assert.match(render(1),/class="student-adviser-heading"><p class="student-adviser-name"><span class="adviser-active-dot"[^>]*><\/span><strong>Approved Adviser<\/strong><\/p><span class="status-badge status-approved">Assigned<\/span>/);
  assert.doesNotMatch(render(0),/adviser-active-dot/);
  assert.doesNotMatch(render(1,false),/adviser-active-dot/); // Signed out or idle past the window.
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(StudentAdviserDetails,{data:{...assigned,assignment:{...assigned.assignment,adviser_active:1}}})),/adviser-active-dot/); // Older API without presence.
}));
