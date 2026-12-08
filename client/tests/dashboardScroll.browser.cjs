// Run after npm run build: node --test tests/dashboardScroll.browser.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const ts=require('typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
require.extensions['.css']=()=>{};
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {AdminTable}=require('../src/components/admin/AdminUI.tsx');
const browser=process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const assets=path.resolve(__dirname,'../dist/assets');
const cssFile=fs.existsSync(assets) && fs.readdirSync(assets).find(file=>file.endsWith('.css'));
test('dashboard table captions do not create a second document scrollbar', {skip:!fs.existsSync(browser) || !cssFile},()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'repository-scroll-'));
 try {
  const table=renderToStaticMarkup(React.createElement(AdminTable,{caption:'Adviser workload',columns:[{key:'name',header:'Adviser',render:row=>row.name}],rows:Array.from({length:40},(_,i)=>({id:String(i),name:'Adviser '+i})),empty:'No advisers'}));
  const css=fs.readFileSync(path.join(assets,cssFile),'utf8');
  for(const role of ['head','adviser']) {
  const fixture=path.join(root,role+'-layout.html');
  fs.writeFileSync(fixture,`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div class="workspace dashboard-workspace ${role==='head' ? 'student-workspace staff-interface head-interface' : 'staff-interface adviser-interface head-page admin-page head-admin-page'}"><aside class="workspace-sidebar"><div class="sidebar-shell">Navigation</div></aside><main class="workspace-main"><header class="workspace-header">Header</header><section class="workspace-content"><div class="department-analytics"><div class="head-page admin-page head-admin-page"><div class="student-page"><h1>Analytics</h1><div style="height:1000px">Research output</div><section class="student-section">${table}</section></div></div></div></section></main></div><script>const content=document.querySelector('.workspace-content');const result={viewport:innerHeight,documentHeight:document.documentElement.scrollHeight,documentWidth:document.documentElement.scrollWidth,viewportWidth:innerWidth,panelHeight:content.clientHeight,panelScrollHeight:content.scrollHeight};content.scrollTop=200;result.panelScrollTop=content.scrollTop;window.scrollTo(0,200);result.documentScrollTop=scrollY;document.body.appendChild(Object.assign(document.createElement('output'),{id:'result',style:'position:fixed;top:0;left:0',textContent:JSON.stringify(result)}));</script></body></html>`);
  for(const width of [1440,768,390]){
   const run=spawnSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-software-rasterizer','--no-first-run','--user-data-dir='+path.join(root,role+'-profile-'+width),'--window-size='+width+',900','--dump-dom','file:///'+fixture.replaceAll('\\','/')],{encoding:'utf8',timeout:20000,maxBuffer:3e6});
   assert.equal(run.status,0,run.stderr);
   const match=run.stdout.match(/<output id="result"[^>]*>(.*?)<\/output>/);
   assert(match,'browser must return layout measurements');const result=JSON.parse(match[1]);
   assert.equal(result.documentHeight,result.viewport,'no document vertical overflow at '+width);
   assert.equal(result.documentWidth,result.viewportWidth,'no document horizontal overflow at '+width);
   assert(result.panelScrollHeight>result.panelHeight,'long records remain accessible');
   assert.equal(result.panelScrollTop,200,'content panel scrolls');
   assert.equal(result.documentScrollTop,0,'outer document stays fixed');
  }
  }
 } finally {
  // Only remove the uniquely created test directory inside the system temp directory.
  assert(path.resolve(root).startsWith(path.resolve(os.tmpdir())+path.sep));
  fs.rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:200});
 }
});
