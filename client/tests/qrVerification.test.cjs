const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
for(const extension of ['.ts','.tsx'])require.extensions[extension]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,filename);
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {VerificationResult}=require('../src/components/public/VerificationResult.tsx');
test('student verification displays authors, actual approval, date and exact version',()=>{
  const html=renderToStaticMarkup(React.createElement(VerificationResult,{record:{source_type:'student_submission',title:'Approved <Research>',authors:['Author One','Author Two'],verification_id:'fixture-code',approval_status:'approved',approved_at:'2026-10-15T01:00:00Z',version_number:2,verification_scope:'Department Head approval of the identified manuscript version.'}}));
  for(const text of ['Verified Approved Manuscript','Author One, Author Two','Approval status: Approved by Department Head','October 15, 2026','Approved version: 2','fixture-code'])assert(html.includes(text),text);
  assert(html.includes('Approved &lt;Research&gt;'));assert(!html.includes('Research year:'));
});
test('historical verification retains provenance wording without implying academic approval',()=>{
  const html=renderToStaticMarkup(React.createElement(VerificationResult,{record:{source_type:'historical_import',title:'Archive record',research_year:2000,verification_id:'historical-code',verified_at:'2026-10-15',access_level:'public_metadata',verification_scope:'Repository provenance and publication permission; not academic approval.'}}));
  assert(html.includes('Archived Historical Record'));assert(html.includes('Research year: 2000'));assert(html.includes('not academic approval'));assert(!html.includes('Approval status:'));
});

test('verification displays available metadata for both sources and hides missing fields',()=>{
  for (const source_type of ['student_submission','historical_import']) {
    const record={source_type,title:'Record',authors:[],approved_at:'2026-10-20',research_year:2025,verification_id:'code',department:'Engineering',program:'Computer Engineering',adviser_name:'Adviser Example'};
    const html=renderToStaticMarkup(React.createElement(VerificationResult,{record}));
    for(const value of ['Engineering','Computer Engineering','Adviser Example','2025']) assert(html.includes(value));
    const missing=renderToStaticMarkup(React.createElement(VerificationResult,{record:{...record,department:null,program:null,adviser_name:null,research_year:null}}));
    for(const value of ['<dt>Department','<dt>Program','<dt>Adviser','<dt>Research year','Not provided']) assert(!missing.includes(value));
  }
});
