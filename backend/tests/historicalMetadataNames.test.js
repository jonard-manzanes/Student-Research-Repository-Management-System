const {test}=require('node:test');
const assert=require('node:assert/strict');
const {metadata}=require('../src/validators/historicalImportValidation');
const input={title:'Original TITLE',abstract:'Original ABSTRACT',keywords:['RFID'],authors:['jONARD   MANZANES','MAR\u00cdA-JOS\u00c9 O\u2019NEILL'],adviserName:'DR. JUAN dELA CRUZ',headName:'aNA m. sANTOS',researchYear:2025,departmentId:1,programId:1,publicationAuthorized:true};
test('historical metadata capitalizes contributor names before create and correction persist them',()=>{
  const result=metadata(input);
  assert.deepEqual(result.authors,['Jonard Manzanes','Mar\u00eda-Jos\u00e9 O\u2019Neill']);
  assert.equal(result.adviserName,'Dr. Juan Dela Cruz');
  assert.equal(result.headName,'Ana M. Santos');
  assert.equal(result.title,input.title); assert.equal(result.abstract,input.abstract);
  assert.deepEqual(result.keywords,input.keywords);
  assert.deepEqual(metadata({...input,authors:JSON.stringify(input.authors)}),result);
  assert.deepEqual(metadata(result),result);
});
test('contributor normalization retains required text and duplicate author validation',()=>{
  for(const body of [{authors:['JUAN','juan']},{authors:[' ']},{adviserName:''},{headName:42}])
    assert.throws(()=>metadata({...input,...body}),{statusCode:400});
});
