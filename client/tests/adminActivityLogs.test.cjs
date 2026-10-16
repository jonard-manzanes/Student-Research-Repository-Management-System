const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const ts=require('typescript');
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const {activityLogDate}=require('../src/utils/adminActivityLog.ts');
test('activity filters use Philippine calendar dates around UTC midnight',()=>{
  assert.equal(activityLogDate('2026-10-14T16:30:00Z'),'2026-10-15');
  assert.equal(activityLogDate('2026-10-14T15:30:00Z'),'2026-10-14');
  assert.equal(activityLogDate(null),'');assert.equal(activityLogDate('invalid'),'');
});
