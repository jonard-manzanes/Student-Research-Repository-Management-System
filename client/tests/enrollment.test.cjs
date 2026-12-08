const {test,afterEach} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts','.tsx']) require.extensions[extension] = (module,filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
}).outputText,filename);
require.extensions['.css'] = () => {};
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const service = require('../src/services/enrollmentService.ts');
const events = require('../src/contexts/sessionEvents.ts');
const {EnrollmentImportForm,EnrollmentStudentForm,EnrollmentBatchForm} = require('../src/components/workspace/EnrollmentForms.tsx');
const originalFetch = global.fetch,originalWindow = global.window;
afterEach(() => {global.fetch=originalFetch;global.window=originalWindow;});
const jsonResponse = data => new Response(JSON.stringify({success:true,data}),{headers:{'Content-Type':'application/json'}});
test('enrollment list sends authenticated search, status and pagination filters',async() => {
  global.fetch = async(url,options) => {
    assert.match(url,/\/api\/head\/enrollment\?/);assert.match(url,/search=Juan/);assert.match(url,/pageSize=5/);
    assert.equal(options.headers.Authorization,'Bearer head-token');assert.equal(options.cache,'no-store');return jsonResponse({items:[]});
  };
  assert.deepEqual(await service.getEnrollment('head-token',{search:'Juan',status:'pending',pageSize:'5'}),{items:[]});
});
test('import preview uploads the original file without adding department or year columns',async() => {
  const file = new File(['First Name,Middle Name,Last Name,Institutional Email Address'],'list.csv');
  global.fetch = async(url,options) => {
    assert.match(url,/\/preview$/);assert.equal(options.method,'POST');assert.equal(options.body.get('file').name,'list.csv');assert.equal(options.body.has('department_id'),false);
    return jsonResponse({records:[],errors:[],total:0});
  };
  assert.equal((await service.previewEnrollment('head-token',file)).total,0);
});
test('record and batch edits use backend PATCH and preserve individual dates',async() => {
  global.fetch = async(url,options) => {assert.match(url,/\/records\/5$/);assert.equal(options.method,'PATCH');assert.deepEqual(JSON.parse(options.body),{expiration_date:'2027-06-01'});return jsonResponse({});};
  await service.updateEnrollment('head-token','/records/5',{expiration_date:'2027-06-01'},'PATCH');
});
test('validation errors are displayed using backend message; missing sessions never send requests',async() => {
  global.fetch = async() => new Response(JSON.stringify({success:false,message:'Duplicate email in batch'}),{status:409});
  await assert.rejects(service.updateEnrollment('head-token','/records',{}),/Duplicate email/);
  global.fetch = async() => assert.fail('No request without a session');
  await assert.rejects(service.getEnrollment(null,{}),/Sign in/);
});
test('enrollment rejection preserves restriction message before ending the browser session',async() => {
  const storage = new Map(),dispatched=[];
  global.window={localStorage:{setItem:(k,v) => storage.set(k,v)},dispatchEvent:event => dispatched.push(event.type)};
  const response = new Response(JSON.stringify({code:'ENROLLMENT_EXPIRED',message:'Your enrollment eligibility has expired.'}),{status:401});
  events.notifyAuthSessionExpired(response);
  await new Promise(resolve => setTimeout(resolve,20));
  assert.equal(storage.get('enrollmentRestrictionMessage'),'Your enrollment eligibility has expired.');assert.deepEqual(dispatched,['auth:session-expired']);
  assert.equal((await response.json()).code,'ENROLLMENT_EXPIRED','Reading the clone must preserve the caller response');
});
test('ordinary authentication failure ends session without inventing an enrollment error',async() => {
  const storage = new Map(),dispatched=[];
  global.window={localStorage:{setItem:(k,v) => storage.set(k,v)},dispatchEvent:event => dispatched.push(event.type)};
  events.notifyAuthSessionExpired(new Response(JSON.stringify({message:'Expired token'}),{status:401}));
  await new Promise(resolve => setTimeout(resolve,20));assert.equal(storage.size,0);assert.equal(dispatched.length,1);
});
test('import form offers every requested validity period and requires preview before import',() => {
  const html=renderToStaticMarkup(React.createElement(EnrollmentImportForm,{token:'head-token',busy:false,save:async()=>{}}));
  for (const months of [3,4,5,6,8,12]) assert.match(html,new RegExp('>'+months+' months<'));
  assert.match(html,/Custom date range/);assert.match(html,/Confirm import/);assert.match(html,/disabled=""/);assert.doesNotMatch(html,/Student ID|Program selection/);
});
test('student form supports optional middle name and individual validity extensions',() => {
  const html=renderToStaticMarkup(React.createElement(EnrollmentStudentForm,{record:{id:5,first_name:'Juan',last_name:'Cruz',email:'juan@evsu.edu.ph',start_date:'2026-01-01',expiration_date:'2026-12-31'},batches:[],busy:false,save:async()=>{}}));
  assert.match(html,/Middle name \(optional\)/);assert.match(html,/individual exceptions/);assert.match(html,/2026-12-31/);assert.doesNotMatch(html,/Student ID/);
});
test('batch validity form explains individual exceptions and uses inclusive UTC dates',() => {
  const html=renderToStaticMarkup(React.createElement(EnrollmentBatchForm,{batch:{start_date:'2026-01-01',expiration_date:'2026-12-31'},busy:false,save:async()=>{}}));
  assert.match(html,/without individual date exceptions/);assert.match(html,/inclusive, UTC/);
});
