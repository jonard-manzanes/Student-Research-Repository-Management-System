const {test,afterEach}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,filename);
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),{MemoryRouter}=require('react-router');
const {DuplicateManuscriptModal}=require('../src/components/student/DuplicateManuscriptModal.tsx');
const api=require('../src/services/manuscriptService.ts');
const originalWindow=global.window,originalXhr=global.XMLHttpRequest;
afterEach(()=>{global.window=originalWindow;global.XMLHttpRequest=originalXhr;});
const confirmed={code:'MANUSCRIPT_ALREADY_SUBMITTED',title:'Manuscript Already Submitted',message:'A manuscript with this title and matching authors has already been submitted by a member of your research group. Please check with your co-authors before submitting again.'};
const possible={code:'POSSIBLE_DUPLICATE_MANUSCRIPT',title:'Possible Duplicate Manuscript',message:'A manuscript with a similar title already exists. Please confirm that your research has not been submitted by another group member.'};
function render(duplicate,busy=false){return renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(DuplicateManuscriptModal,{duplicate,busy,onClose:()=>{},onConfirm:()=>{}})));}
test('confirmed duplicates use the existing modal without a bypass or unauthorized manuscript link',()=>{
  const html=render({...confirmed,accessMessage:'Request access from the existing owner or adviser.'});
  assert(html.includes(confirmed.title));assert(html.includes(confirmed.message));assert(html.includes('Request access'));assert(!html.includes('Confirm and submit'));assert(!html.includes('View existing manuscript'));
  assert(render({...confirmed,existingManuscriptId:123}).includes('href="/student/manuscripts/123"'));
});
test('possible duplicate confirmation retains a distinct warning and disables actions while submitting',()=>{
  const html=render(possible);assert(html.includes(possible.title));assert(html.includes(possible.message));assert(html.includes('Confirm and submit'));assert(render(possible,true).includes('Submitting...'));assert.equal(render(null),'');
});
test('submission client preserves structured duplicate feedback and acknowledges only an explicit retry',async()=>{
  let payload=possible;const requests=[],events=[];global.window={dispatchEvent:event=>events.push(event.type)};
  global.XMLHttpRequest=class{
    upload={};open(){}setRequestHeader(){}
    send(body){requests.push(body);this.status=payload?409:201;this.responseText=JSON.stringify(payload?{success:false,...payload}:{success:true,message:'Saved',data:{manuscriptId:123}});this.onload();}
  };
  const input={title:'Research',authorIds:[1,2],pdf:new File(['%PDF-test'],'test.pdf',{type:'application/pdf'})};
  await assert.rejects(api.submitManuscript(input,'token'),error=>error instanceof api.ManuscriptDuplicateError&&error.details.code===possible.code);
  assert.equal(requests[0].get('acknowledgePossibleDuplicate'),null);assert.equal(events.length,0);
  payload=null;await api.submitManuscript({...input,acknowledgePossibleDuplicate:true},'token');assert.equal(requests[1].get('acknowledgePossibleDuplicate'),'true');assert.deepEqual(events,[api.MANUSCRIPTS_CHANGED_EVENT]);
  payload={...confirmed,existingManuscriptId:123};await assert.rejects(api.submitManuscript(input,'token'),error=>error.details.existingManuscriptId===123);
});
