const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
for(const ext of ['.ts','.tsx']) require.extensions[ext]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,filename);
require.extensions['.css']=()=>{};
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const auth=require('../src/hooks/useAuth.ts');
const resources=require('../src/hooks/useStudentResource.ts');
const {RepositoryRecordModal}=require('../src/components/admin/RepositoryRecordModal.tsx');
const record={id:42,title:'A very long research title '.repeat(20),authors:['First Author','Second Author'],abstract:'Complete original abstract.\n\n'+ 'Original research content. '.repeat(300),keywords:['Energy','Education'],status:'archived',source_type:'historical_import',department:'Department of Research',program:'Research Program',research_year:2020,adviser_name:'Original Adviser',head_name:'Original Head',repository_eligible:0,verification_id:'qr-42',historical_qr_available:1,created_at:'2026-01-01',imported_at:'2026-01-02',imported_by:5,publication_authorized:false,file_name:'original.pdf',evidence_file_name:'evidence.pdf',source_information:'Original library collection',approval_evidence:'Signed approval retained',versions:Array.from({length:30},(_,i)=>({version_number:i+1,change_summary:'Original version summary '+i,created_at:'2026-01-01'})),reviews:[{id:1,reviewer_role:'department_head',reviewer_name:'Original Reviewer',decision:'approved',version_number:1,remarks:'Full original approval remarks.',reviewed_at:'2026-01-01'}]};
function render(data=record,overrides={}){
 const originalAuth=auth.useAuth,originalResource=resources.useStudentResource;
 auth.useAuth=()=>({token:'admin'});resources.useStudentResource=()=>({data,isLoading:false,error:'',refresh(){},...overrides});
 try{return renderToStaticMarkup(React.createElement(RepositoryRecordModal,{id:42,onClose(){},onEdit(){}}));}
 finally{auth.useAuth=originalAuth;resources.useStudentResource=originalResource;}
}
test('organized manuscript dialog preserves full long content and historical actions',()=>{
 const html=render();
 for(const value of [record.title,record.abstract,'First Author, Second Author','Research Program','Original Adviser','Original Head','Original library collection','Signed approval retained','Original version summary 29','Full original approval remarks.','Download original PDF','Download evidence','Download QR','Correct historical metadata']) assert(html.includes(value),value.slice(0,60));
 assert.match(html,/manuscript-detail-modal/);assert.match(html,/role="dialog"/);
 assert.equal((html.match(/aria-label="Close dialog"/g)||[]).length,1);
 assert.match(html,/<details class="manuscript-detail-disclosure"><summary>Version history/);
 assert.match(html,/<details class="manuscript-detail-disclosure"><summary>Approval history/);
 assert(!html.includes('Repository record'));assert(html.includes('Publication permission'));
});
test('student approval remains distinct from publication and historical downloads',()=>{
 const html=render({...record,source_type:'student_submission',status:'approved',repository_eligible:0,versions:[],reviews:[],authors:[],abstract:'',keywords:[]});
 assert.match(html,/>Approved<\/span>/);assert(!html.includes('>Published</span>'));
 assert(!html.includes('Correct historical metadata'));assert(!html.includes('Download original PDF'));
 assert(html.includes('No versions recorded.'));assert(html.includes('No reviews recorded.'));
});
test('details loading and errors do not show stale manuscript content',()=>{
 assert(render(record,{isLoading:true}).includes('Loading manuscript details'));
 const html=render(record,{error:'Connection failed'});assert(html.includes('Connection failed'));assert(html.includes('Try again'));assert(!html.includes(record.title));
});
