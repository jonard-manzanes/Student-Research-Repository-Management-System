const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'), {
  compilerOptions:{ module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022 },
}).outputText,filename);
const { validateRevisionPdf }=require('../src/utils/manuscriptRevision.ts');
const { submitManuscriptRevision,MANUSCRIPTS_CHANGED_EVENT }=require('../src/services/manuscriptService.ts');

test('PDF validation accepts actual signatures and rejects missing, renamed, empty and oversized files',async()=>{
  await validateRevisionPdf(new File(['%PDF-1.7\nfile'],'revised.pdf',{type:'application/pdf'}));
  await validateRevisionPdf(new File(['%PDF-1.7\nfile'],'REVISED.PDF'));
  await validateRevisionPdf({name:'limit.pdf',type:'application/pdf',size:50*1024*1024,slice:()=>new Blob(['%PDF-'])});
  for(const file of [
    null,new File(['%PDF-1.7'],'revised.txt',{type:'application/pdf'}),
    new File(['renamed text'],'revised.pdf',{type:'application/pdf'}),
    new File([],'empty.pdf',{type:'application/pdf'}),
    new File(['%PDF-1.7'],'revised.pdf',{type:'text/plain'}),
    {name:'large.pdf',type:'application/pdf',size:50*1024*1024+1},
  ]) await assert.rejects(()=>validateRevisionPdf(file));
});

test('revision service sends authenticated multipart data and invalidates resources only after success',async()=>{
  const previousFetch=global.fetch,previousWindow=global.window;
  global.window=new EventTarget();
  let invalidated=0,expired=0;
  window.addEventListener(MANUSCRIPTS_CHANGED_EVENT,()=>invalidated++);
  window.addEventListener('auth:session-expired',()=>expired++);
  const input={pdf:new File(['%PDF-1.7'],'revised.pdf',{type:'application/pdf'}),response:'  My response  ',revisionId:10,currentVersion:2};
  try {
    global.fetch=async(url,options)=>{
      assert.equal(url,'http://localhost:5000/api/manuscripts/42/revisions');
      assert.equal(options.method,'POST');
      assert.equal(options.headers.Authorization,'Bearer student-token');
      assert.equal(options.headers['Content-Type'],undefined);
      assert.equal(options.body.get('pdf').name,'revised.pdf');
      assert.equal(options.body.get('response'),'My response');
      assert.equal(options.body.get('revisionId'),'10');
      assert.equal(options.body.get('currentVersion'),'2');
      return new Response(JSON.stringify({success:true,data:{manuscriptId:42,current_version:3,status:'under_department_head_review'}}),{status:201});
    };
    assert.equal((await submitManuscriptRevision('student-token',42,input)).current_version,3);
    assert.equal(invalidated,1);
    global.fetch=async()=>new Response(JSON.stringify({success:false,message:'Revision has changed'}),{status:409});
    await assert.rejects(()=>submitManuscriptRevision('student-token',42,input),/Revision has changed/);
    assert.equal(invalidated,1);
    global.fetch=async()=>new Response(JSON.stringify({success:false,message:'Expired'}),{status:401});
    await assert.rejects(()=>submitManuscriptRevision('student-token',42,input),/Expired/);
    assert.equal(expired,1);
    global.fetch=async()=>{throw new Error('Connection lost');};
    await assert.rejects(()=>submitManuscriptRevision('student-token',42,input),/Refresh to check/);
    await assert.rejects(()=>submitManuscriptRevision(null,42,input),/sign in again/);
    assert.equal(invalidated,1);
  } finally { global.fetch=previousFetch;global.window=previousWindow; }
});

test('detail refresh retains loaded data during file-picker focus and clears it when the resource changes',async()=>{
  const Module=require('node:module');
  const slots=[];
  let index=0;
  const react={
    useState(initial) {const slot=index++;if(!(slot in slots)) slots[slot]=initial;return [slots[slot],next=>{slots[slot]=typeof next==='function'?next(slots[slot]):next;}];},
    useRef(initial) {const slot=index++;return slots[slot]??={current:initial};},
    useCallback(callback,deps) {const slot=index++,old=slots[slot];if(!old||deps.some((value,i)=>value!==old.deps[i]))slots[slot]={deps,value:callback};return slots[slot].value;},
    useEffect(effect,deps) {const slot=index++,old=slots[slot];if(!old||deps.some((value,i)=>value!==old.deps[i])) {old?.cleanup?.();slots[slot]={deps,cleanup:effect()};}},
  };
  const filename=require.resolve('../src/hooks/useStudentResource.ts');
  delete require.cache[filename];
  const originalLoad=Module._load;
  let hook;
  Module._load=function(name,parent,...rest){return name==='react'&&parent?.filename===filename?react:originalLoad.call(this,name,parent,...rest);};
  try {hook=require(filename).useStudentResource;}finally{Module._load=originalLoad;}
  const oldWindow=global.window,oldDocument=global.document;
  global.window=new EventTarget();
  global.document=new EventTarget();
  document.visibilityState='visible';
  let reads=0,resolveRead;
  const load=async()=>{reads++;return new Promise(resolve=>{resolveRead=resolve;});};
  const render=(loader=load)=>{index=0;return hook(loader,true);};
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  try {
    render();await tick();resolveRead({id:101});await tick();
    assert.equal(render().data.id,101);
    window.dispatchEvent(new Event('focus'));
    render();await tick();
    assert.equal(render().data.id,101,'a background refresh keeps the upload form mounted');
    resolveRead({id:101});await tick();
    window.dispatchEvent(new Event(MANUSCRIPTS_CHANGED_EVENT));
    render();await tick();resolveRead({id:101,current_version:2});await tick();
    assert.equal(render().data.current_version,2);
    assert.equal(reads,3);
    const other=async()=>new Promise(resolve=>{resolveRead=resolve;});
    render(other);await tick();
    assert.equal(render(other).data,null,'a different manuscript or session does not retain private data');
    resolveRead({id:102});await tick();
    assert.equal(render(other).data.id,102);
  }finally{
    slots.forEach(slot=>slot?.cleanup?.());
    global.window=oldWindow;global.document=oldDocument;
    delete require.cache[filename];
  }
});
