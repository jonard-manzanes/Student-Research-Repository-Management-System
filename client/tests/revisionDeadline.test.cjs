const {test,afterEach}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const ts=require('typescript');
for(const extension of ['.ts','.tsx'])require.extensions[extension]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,filename);
require.extensions['.css']=()=>{};
const {extendRevisionDeadline}=require('../src/services/revisionDeadlineService.ts');
const {isRevisionOverdue,manilaDate}=require('../src/utils/manuscriptRevision.ts');
const originalFetch=global.fetch,originalWindow=global.window;
afterEach(()=>{global.fetch=originalFetch;global.window=originalWindow;});

test('frontend and server deadlines use the same Philippine midnight boundary',()=>{
  assert.equal(manilaDate(new Date('2026-10-12T16:00:00Z')),'2026-10-13');
  assert.equal(isRevisionOverdue('2026-10-12',new Date('2026-10-12T15:59:59Z')),false);
  assert.equal(isRevisionOverdue('2026-10-12',new Date('2026-10-12T16:00:00Z')),true);
});

test('both reviewer extensions preserve request/version identity and refresh only after success',async()=>{
  const events=[];global.window={dispatchEvent:event=>events.push(event.type)};
  for(const role of ['adviser','department_head']){
    global.fetch=async(url,options)=>{
      assert.equal(new URL(url).pathname,'/api/'+(role==='adviser'?'adviser':'head')+'/manuscripts/101/extend-deadline');
      assert.equal(options.headers.Authorization,'Bearer reviewer-token');
      assert.equal(options.method,'POST');
      assert.deepEqual(JSON.parse(options.body),{revisionId:20,currentVersion:2,dueDate:'2099-12-31'});
      return new Response(JSON.stringify({success:true,data:{due_date:'2099-12-31'}}));
    };
    assert.equal(await extendRevisionDeadline('reviewer-token',role,101,20,2,'2099-12-31'),'2099-12-31');
  }
  assert.deepEqual(events,['manuscripts-changed','manuscripts-changed']);
  global.fetch=async()=>new Response(JSON.stringify({success:false,message:'Not your revision'}),{status:403});
  await assert.rejects(extendRevisionDeadline('token','adviser',101,20,2,'2099-12-31'),/Not your revision/);
  assert.equal(events.length,2);
  global.fetch=async()=>new Response(JSON.stringify({success:false,message:'Expired session'}),{status:401});
  await assert.rejects(extendRevisionDeadline('token','department_head',101,20,2,'2099-12-31'),/Expired session/);
  assert.equal(events.at(-1),'auth:session-expired');
  await assert.rejects(extendRevisionDeadline(null,'adviser',101,20,2,'2099-12-31'),/session/);
});

test('adviser and department head share compact initially collapsed deadline controls',()=>{
  const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');
  const {AuthContext}=require('../src/contexts/AuthContextStore.ts');
  const {RevisionDeadlineExtension}=require('../src/components/workspace/RevisionDeadlineExtension.tsx');
  for(const role of ['adviser','department_head']){
    const markup=renderToStaticMarkup(React.createElement(AuthContext.Provider,{value:{token:'token'}},React.createElement(RevisionDeadlineExtension,{manuscriptId:101,currentVersion:2,role,revision:{id:20,due_date:'2099-12-31'}})));
    assert(markup.includes('Extend Deadline'));assert(markup.includes('2099-12-31'));
    assert(markup.includes('Philippine time'));assert(!markup.includes('type="date"'));
  }
});
