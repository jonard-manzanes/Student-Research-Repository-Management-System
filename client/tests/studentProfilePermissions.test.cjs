const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),ts=require('typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
require.extensions['.css']=()=>{};
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),{MemoryRouter}=require('react-router');const {AuthContext}=require('../src/contexts/AuthContextStore.ts');const {ProfileAccountActions}=require('../src/components/ProfileAccountActions.tsx');
const resources=require('../src/hooks/useStudentResource.ts');
function render(Component,role,props={}){return renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(AuthContext.Provider,{value:{token:'profile-session',user:{id:1,role,first_name:'Recorded',last_name:'Student',email:'student@example.test'},signIn(){}}},React.createElement(Component,props))));}
test('student account controls omit identity editing while faculty editing remains available',()=>{
 const student=render(ProfileAccountActions,'student');assert(!student.includes('Edit information'));assert(!student.includes('First name'));assert(!student.includes('Last name'));assert(student.includes('Change password'));
 for(const role of ['adviser','department_head','administrator'])assert(render(ProfileAccountActions,role).includes('Edit information'),role);
});
test('student profile keeps photo editing and read-only identity information',()=>{
 const original=resources.useStudentResource;resources.useStudentResource=()=>({data:{student:{id:1},programs:[],departments:[]},isLoading:false,error:'',refresh(){}});
 try{const Profile=require('../src/pages/student/Profile.tsx').default;const html=render(Profile,'student');assert(html.includes('Recorded Student'));assert(html.includes('student@example.test'));assert(html.includes('Choose profile photo'));assert(html.includes('Upload profile photo'));assert(!html.includes('Edit information'));assert(!html.includes('Edit account information'));assert(!html.includes('name="first_name"'));}
 finally{resources.useStudentResource=original;}
});
