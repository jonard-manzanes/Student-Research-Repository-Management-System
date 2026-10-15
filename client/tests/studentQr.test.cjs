const {test,afterEach}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
for(const extension of ['.ts','.tsx'])require.extensions[extension]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,filename);
require.extensions['.css']=()=>{};
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {StudentQrPreview,StudentManuscriptQr}=require('../src/components/student/StudentManuscriptQr.tsx');
const {getStudentManuscriptQr}=require('../src/services/manuscriptService.ts');
const fetchOriginal=global.fetch;
afterEach(()=>{global.fetch=fetchOriginal;});
test('QR viewing uses the protected endpoint with cancellation and propagates unavailable errors',async()=>{
  const controller=new AbortController();
  const record={verification_id:'code',verification_url:'https://repository.example/verify?code=code',qr_svg:'<svg/>',version_number:2};
  global.fetch=async(url,options)=>{
    assert.match(url,/\/api\/manuscripts\/101\/qr$/);assert.equal(options.headers.Authorization,'Bearer student-token');assert.equal(options.cache,'no-store');assert.equal(options.signal,controller.signal);
    return new Response(JSON.stringify({success:true,data:record}));
  };
  assert.deepEqual(await getStudentManuscriptQr('student-token',101,controller.signal),record);
  global.fetch=async()=>new Response(JSON.stringify({success:false,message:'QR code is not available for this manuscript version.'}),{status:404});
  await assert.rejects(getStudentManuscriptQr('student-token',101),/not available/);
  await assert.rejects(getStudentManuscriptQr(null,101),/sign in again/);
});
test('QR preview shows a saved SVG image, exact version and public verification link',()=>{
  const record={verification_id:'fixture-code',verification_url:'https://repository.example/verify?code=fixture-code',qr_svg:'<svg xmlns="http://www.w3.org/2000/svg"/>',version_number:2};
  const html=renderToStaticMarkup(React.createElement(StudentQrPreview,{record}));
  assert(html.includes('data:image/svg+xml'));assert(html.includes('alt="Verification QR code for approved version 2"'));assert(html.includes('Approved version 2'));assert(html.includes('fixture-code'));assert(html.includes('Open public verification'));assert(html.includes('rel="noopener noreferrer"'));assert(!html.includes('<svg'));
});
test('QR row stays hidden until a valid current-version record is confirmed',()=>{
  const resource=require('../src/hooks/useStudentResource.ts');
  const original=resource.useStudentResource;
  const record={verification_id:'fixture-code',verification_url:'https://repository.example/verify?code=fixture-code',qr_svg:'<svg/>',version_number:2};
  const render=()=>renderToStaticMarkup(React.createElement(StudentManuscriptQr,{token:'student-token',manuscriptId:101,currentVersion:2}));
  try {
    for(const state of [{data:null,isLoading:true,error:''},{data:null,isLoading:false,error:'Missing record'},{data:{...record,version_number:1},isLoading:false,error:''},{data:{...record,qr_svg:''},isLoading:false,error:''}]){
      resource.useStudentResource=()=>state;assert.equal(render(),'');
    }
    resource.useStudentResource=()=>({data:record,isLoading:false,error:''});
    const html=render();assert(html.includes('QR Verification'));assert(html.includes('View QR'));assert(html.includes('Ready to verify'));assert(html.includes('student-qr-view-button'));assert(!html.includes('role="dialog"'));assert(!html.includes('<img'));
  } finally {resource.useStudentResource=original;}
});
