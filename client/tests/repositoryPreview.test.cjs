const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),ts=require('typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
require.extensions['.css']=()=>{};
const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');const router=require('react-router');
const pdfHook=require('../src/hooks/useManuscriptPdf.ts');const resources=require('../src/hooks/useStudentResource.ts');const {AuthContext}=require('../src/contexts/AuthContextStore.ts');
const {RepositoryPdfPreview}=require('../src/components/student/RepositoryPdfPreview.tsx');
function withPdf(state,run){const original=pdfHook.useManuscriptPdf;pdfHook.useManuscriptPdf=()=>({previewUrl:'',loading:null,error:'',loadPdf(){},...state});try{return run();}finally{pdfHook.useManuscriptPdf=original;}}
const props={token:'session',manuscriptId:42,fileName:'Stored research.pdf',version:5,loadFile(){}};
test('repository document automatically starts a protected preview and cancels duplicate setup on cleanup',async()=>{
 const previous={pdf:pdfHook.useManuscriptPdf,effect:React.useEffect,event:React.useEffectEvent};let cleanup,calls=[];
 pdfHook.useManuscriptPdf=()=>({previewUrl:'',loading:null,error:'',loadPdf:action=>calls.push(action)});React.useEffectEvent=fn=>fn;React.useEffect=fn=>{cleanup=fn();};
 try{RepositoryPdfPreview(props);await Promise.resolve();assert.deepEqual(calls,['preview']);calls=[];RepositoryPdfPreview(props);cleanup();await Promise.resolve();assert.deepEqual(calls,[]);RepositoryPdfPreview({...props,fileName:null});await Promise.resolve();assert.deepEqual(calls,[]);}finally{pdfHook.useManuscriptPdf=previous.pdf;React.useEffect=previous.effect;React.useEffectEvent=previous.event;}
});
test('embedded PDF, file name, download and retry states remain accessible',()=>{
 withPdf({previewUrl:'blob:private-pdf'},()=>{const html=renderToStaticMarkup(React.createElement(RepositoryPdfPreview,props));assert(html.includes('PDF manuscript'));assert(html.includes('Stored research.pdf'));assert(html.includes('Download PDF'));assert(html.includes('<iframe'));assert(html.includes('blob:private-pdf#toolbar=0'));assert(html.includes('title="PDF preview: Stored research.pdf"'));});
 withPdf({error:'PDF access denied'},()=>{const html=renderToStaticMarkup(React.createElement(RepositoryPdfPreview,props));assert(html.includes('role="alert"'));assert(html.includes('PDF access denied'));assert(html.includes('Retry PDF preview'));assert(!html.includes('<iframe'));});
 withPdf({},()=>{const html=renderToStaticMarkup(React.createElement(RepositoryPdfPreview,{...props,fileName:null}));assert(html.includes('No PDF recorded'));assert(!html.includes('Download PDF'));assert(!html.includes('<iframe'));});
});
test('student, adviser and head repository details share metadata, PDF, abstract and citation layout',()=>{
 const Student=require('../src/pages/student/Repository_Detail.tsx').default;const Head=require('../src/pages/department_head/Manuscript_Detail.tsx').default;
 const original=resources.useStudentResource;
 const record={id:'42',title:'Recorded research',status:'Restricted',manuscript_status:'approved',year:2026,program:'BSIT',adviser:'Recorded Adviser',file_name:'Stored research.pdf',current_version:1,members:[{id:1,first_name:'Actual',last_name:'Author'}],abstract:'Stored abstract',keywords:['Recorded keyword']};
 const render=(Page,path,data,extra={})=>{resources.useStudentResource=()=>({data,isLoading:false,error:'',refresh(){}});return withPdf({previewUrl:'blob:private-pdf'},()=>renderToStaticMarkup(React.createElement(router.MemoryRouter,{initialEntries:[path+'/42']},React.createElement(AuthContext.Provider,{value:{token:'session'}},React.createElement(router.Routes,null,React.createElement(router.Route,{path:path+'/:id',element:React.createElement(Page,extra)}))))));};
 try{const head={...record,id:42,department_name:'Computer Studies',program_name:'BSIT',adviser_name:record.adviser,keywords:JSON.stringify(record.keywords),approved_at:'2026-01-01',submitted_at:'2025-12-01',permissions:{canReview:false},versions:[{id:9,version_number:1,file_name:record.file_name,created_at:'2026-01-01',status:'approved'}],reviews:[],revisions:[]};
 for(const html of [render(Student,'/student/repository',record),render(Student,'/adviser/repository',record,{repositoryPath:'/adviser/repository'}),render(Head,'/head/repository',head,{repository:true,resource:{data:head}})]){
  for(const text of ['repository-record-grid','repository-record-document','repository-record-information','Recorded research','Actual Author','Recorded Adviser','PDF manuscript','Download PDF','<iframe','Stored abstract','Recorded keyword','Cite this Research','Copy APA'])assert(html.replace(/<[^>]*>/g,'').includes(text) || html.includes(text),text);
  assert.equal((html.match(/class="repository-pdf-frame"/g)||[]).length,1);assert(!html.includes('>Approve<'));
 }
 }finally{resources.useStudentResource=original;}
});
test('head repository PDF requests preserve the protected role endpoint and exact version ID',async()=>{
 const service=require('../src/services/headWorkspaceService.ts');const original=global.fetch;let requested;
 global.fetch=async(url,options)=>{requested={url:new URL(url),options};return new Response('%PDF-1.4\nRepository test',{headers:{'Content-Type':'application/pdf'}});};
 try{const blob=await service.getHeadRepositoryPdf('unique-repository-preview-session',4242,undefined,91);assert.equal(blob.type,'application/pdf');assert.equal(requested.url.pathname,'/api/head/repository/4242/file');assert.equal(requested.url.searchParams.get('versionId'),'91');assert.equal(requested.options.headers.Authorization,'Bearer unique-repository-preview-session');}finally{global.fetch=original;}
});

test('student manuscript details embed the current private manuscript PDF with its filename and download action',()=>{
 const Page=require('../src/pages/student/Manuscript_Detail.tsx').default;const service=require('../src/services/manuscriptService.ts');const previous={resource:resources.useStudentResource,pdf:pdfHook.useManuscriptPdf};let pdfArguments;
 const record={id:17,title:'Student research',status:'under_adviser_review',current_version:2,file_name:'Student manuscript.pdf',members:[],reviews:[],revisions:[],versions:[],permissions:{canEditDraft:false},submitted_at:'2026-11-22',abstract:'Recorded abstract',keywords:null};
 resources.useStudentResource=()=>({data:record,isLoading:false,error:'',refresh(){}});pdfHook.useManuscriptPdf=(...args)=>{pdfArguments=args;return {previewUrl:'blob:student-private-pdf',loading:null,error:'',loadPdf(){}};};
 try {
  const html=renderToStaticMarkup(React.createElement(router.MemoryRouter,{initialEntries:['/student/manuscripts/17#overview']},React.createElement(AuthContext.Provider,{value:{token:'student-session'}},React.createElement(router.Routes,null,React.createElement(router.Route,{path:'/student/manuscripts/:id',element:React.createElement(Page)})))));
  assert(html.includes('<iframe'));assert(html.includes('blob:student-private-pdf#toolbar=0'));assert(html.includes('<p>Student manuscript.pdf</p>'));assert(html.includes('Download PDF'));assert(!html.includes('>Preview PDF<'));
  assert.deepEqual(pdfArguments.slice(0,4),['student-session',17,'Student manuscript.pdf',2]);assert.equal(pdfArguments[4],service.getStudentManuscriptPdf);assert(!html.includes('>Approve<'));
 }finally{resources.useStudentResource=previous.resource;pdfHook.useManuscriptPdf=previous.pdf;}
});
