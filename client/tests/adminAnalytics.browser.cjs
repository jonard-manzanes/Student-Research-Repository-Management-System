// Build first. Set PLAYWRIGHT_MODULE to an installed @playwright/test package.
// Only the browser fixture uses seeded API responses; production reads MySQL.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || '@playwright/test');
const {build,NOTES}=require('../../backend/src/models/adminAnalyticsModel');
const {present,csv}=require('../../backend/src/services/adminReportService');
const {pdf}=require('../../backend/src/services/adminReportPdfService');
const {parse}=require('../../backend/src/validators/adminAnalyticsValidation');
const output=path.resolve(__dirname,'../coverage/admin-analytics-qa');
const root=path.resolve(__dirname,'../dist');
const departments=Array.from({length:18},(_,i)=>({id:i+1,name:i===0?'Engineering':'Department '+String(i+1).padStart(2,'0')}));
const programs=departments.flatMap(d=>[{id:d.id*2-1,name:'Program A '+d.id,department_id:d.id},{id:d.id*2,name:'Program B '+d.id,department_id:d.id}]);
const records=departments.slice(0,17).flatMap(d=>['approved','submitted','revision_required'].map((status,i)=>({department_id:d.id,program_id:d.id*2-1,status,count:i+1,month:'2026-0'+(i+1),year:'2026',academic_year:'2025-2026'})));
function data(input={}){
  const f=parse(input),selectedPrograms=programs.filter(p=>(!f.departmentId||p.department_id===f.departmentId)&&(!f.programId||p.id===f.programId));
  const selectedDepartments=departments.filter(d=>(!f.departmentId||d.id===f.departmentId)&&(!f.programId||selectedPrograms.some(p=>p.department_id===d.id)));
  const selectedRecords=records.filter(r=>(!f.departmentId||r.department_id===f.departmentId)&&(!f.programId||r.program_id===f.programId)&&(!f.status||r.status===f.status));
  return {...build(selectedDepartments,selectedPrograms,[],selectedRecords),academicPeriods:[{label:'2025-2026',count:selectedRecords.reduce((n,r)=>n+r.count,0)}],
    options:{departments,programs,academicYears:['2025-2026'],semesters:['First semester'],periods:[{academic_year:'2025-2026',semester:'First semester'}]},
    generatedAt:'2026-12-11T04:00:00Z',appliedFilters:f,notes:NOTES};
}
test('administrator analytics filters, pagination, details, tooltip, reports, retry and responsive layouts',async()=>{
  fs.mkdirSync(output,{recursive:true});
  const server=http.createServer((req,res)=>{
    let file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory())file=path.join(root,'index.html');
    const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'}[path.extname(file)]||'application/octet-stream';
    res.setHeader('Content-Type',type);fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true});
    const context=await browser.newContext({viewport:{width:1440,height:1000}});
    context.setDefaultTimeout(10000);
    const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    let failNext=false,report,reportPdf,lastReportBody,analyticsRequests=0;
    await page.route('**/api/**',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.pathname==='/api/admin/analytics'){
        analyticsRequests++;
        if(failNext){failNext=false;return route.fulfill({status:500,json:{success:false,message:'Test database unavailable'}});}
        assert(request.headers().authorization?.startsWith('Bearer '));
        return route.fulfill({json:{success:true,data:data(Object.fromEntries(url.searchParams))}});
      }
      if(url.pathname==='/api/admin/reports'){
        lastReportBody=request.postDataJSON();report={...present(data(lastReportBody),lastReportBody.type),id:'a'.repeat(32),expiresAt:new Date(Date.now()+600000).toISOString()};reportPdf=await pdf(report);
        return route.fulfill({status:201,json:{success:true,data:report}});
      }
      if(url.pathname.endsWith('/export/pdf'))return route.fulfill({contentType:'application/pdf',body:reportPdf});
      if(url.pathname.endsWith('/export/csv'))return route.fulfill({contentType:'text/csv',body:csv(report)});
      if(url.pathname==='/api/profile/photo')return route.fulfill({status:404,json:{success:false}});
      return route.fulfill({json:{success:true,data:{}}});
    });
    const origin='http://127.0.0.1:'+server.address().port;
    await page.addInitScript(()=>{
      if(location.protocol!=='http:')return;
      const token='e30.'+btoa(JSON.stringify({id:9,role:'administrator',exp:Math.floor(Date.now()/1000)+3600}))+'.signature';
      localStorage.setItem('authToken',token);localStorage.setItem('authUser',JSON.stringify({id:9,first_name:'Admin',last_name:'Test',email:'admin@evsu.edu.ph',role:'administrator',is_active:true}));
    });
    await page.goto(origin+'/admin/analytics-reports');
    await page.getByRole('heading',{name:'Analytics & Reports',exact:true}).waitFor();
    const table=page.locator('.analytics-performance-table').first();await table.locator('tbody tr').first().waitFor();
    assert.equal(await page.locator('.sidebar-link').filter({hasText:'Analytics & Reports'}).count(),1);
    assert.equal(await page.locator('.admin-analytics-summary .head-summary-card').count(),4);
    assert.equal(await page.locator('.analytics-institution-totals > div').count(),5);
    await page.getByText('More Filters',{exact:true}).click();
    await page.getByLabel('Semester',{exact:true}).waitFor({state:'visible'});
    await page.getByLabel('Start date',{exact:true}).waitFor({state:'visible'});
    await page.getByText('More Filters',{exact:true}).click();
    assert.equal(await table.locator('tbody tr').count(),10);
    await page.getByRole('button',{name:'Next',exact:true}).click();assert.equal(await table.locator('tbody tr').count(),8);
    await page.getByLabel('Rows per page',{exact:true}).selectOption('5');assert.equal(await table.locator('tbody tr').count(),5);
    await page.getByLabel('Search departments',{exact:true}).fill('Engineering');assert.equal(await table.locator('tbody tr').count(),1);
    await page.getByRole('button',{name:'View details for Engineering'}).click();
    await page.getByRole('dialog').getByRole('rowheader',{name:'Program A 1',exact:true}).waitFor();
    await page.getByRole('dialog').getByRole('button',{name:'Close dialog'}).click();
    await page.getByLabel('Search departments',{exact:true}).fill('');
    await page.locator('.analytics-chart-row').first().hover();assert.equal(await page.getByRole('tooltip').count(),1);
    await page.getByLabel('Department',{exact:true}).selectOption('1');await page.waitForFunction(()=>document.querySelectorAll('.analytics-performance-table tbody tr').length===1);
    await page.getByRole('button',{name:'Generate Report',exact:true}).click();
    const dialog=page.getByRole('dialog');assert.equal(await dialog.getByLabel('Department',{exact:true}).inputValue(),'1');
    await dialog.getByLabel('Report type').selectOption('department');
    await dialog.getByRole('button',{name:'Generate preview',exact:true}).click();
    await dialog.locator('iframe').waitFor();assert.equal(lastReportBody.departmentId,'1');assert.equal(lastReportBody.type,'department');
    await dialog.getByRole('button',{name:'Print',exact:true}).waitFor({state:'visible'});
    // Verify print dispatch without opening the browser's system print UI.
    await dialog.locator('iframe').evaluate(frame=>{frame.contentWindow.print=()=>{frame.dataset.printed='true';};});
    await dialog.getByRole('button',{name:'Print',exact:true}).click();assert.equal(await dialog.locator('iframe').getAttribute('data-printed'),'true');
    await dialog.getByLabel('Export format').selectOption('csv');
    const downloadPromise=page.waitForEvent('download');await dialog.getByRole('button',{name:'Download CSV',exact:true}).click();const download=await downloadPromise;
    assert.match(download.suggestedFilename(),/evsu-department-.*\.csv/);await download.saveAs(path.join(output,'department.csv'));
    fs.writeFileSync(path.join(output,'department.pdf'),reportPdf);
    await page.screenshot({path:path.join(output,'report-preview.png')});
    await dialog.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('button',{name:'Reset Filters',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.analytics-performance-table tbody tr').length===10);
    failNext=true;await page.getByLabel('Manuscript status',{exact:true}).selectOption('approved');await page.getByRole('heading',{name:'Could not load analytics'}).waitFor();
    await page.getByRole('button',{name:'Try again',exact:true}).click();await table.locator('tbody tr').first().waitFor();
    for(const width of [1440,1024,768]){
      await page.setViewportSize({width,height:1000});
      await page.screenshot({path:path.join(output,'analytics-'+width+'.png'),fullPage:true});
      const size=await page.evaluate(()=>({doc:document.documentElement.scrollWidth,viewport:innerWidth,main:document.querySelector('.workspace-main').getBoundingClientRect().right,content:document.querySelector('.workspace-content').scrollWidth,client:document.querySelector('.workspace-content').clientWidth}));
      assert(size.doc<=size.viewport+1,JSON.stringify(size));assert(size.content<=size.client+1,JSON.stringify(size));
    }
    await page.setViewportSize({width:1440,height:1000});
    await page.getByRole('heading',{name:'Department performance',exact:true}).scrollIntoViewIfNeeded();
    await page.screenshot({path:path.join(output,'department-performance.png')});
    await page.getByRole('group',{name:'Department and program comparisons',exact:true}).scrollIntoViewIfNeeded();
    await page.screenshot({path:path.join(output,'comparisons.png')});
    assert(analyticsRequests>=4);assert.deepEqual(errors,[]);
    await context.close();
    // Client routing must reject other roles before making an admin analytics request.
    for(const role of ['student','adviser','department_head']){
      const context=await browser.newContext();const page=await context.newPage();let adminCalls=0;
      await page.addInitScript(role=>{if(location.protocol!=='http:')return;localStorage.setItem('authToken','e30.'+btoa(JSON.stringify({id:3,role,exp:Math.floor(Date.now()/1000)+3600}))+'.signature');localStorage.setItem('authUser',JSON.stringify({id:3,first_name:'Test',last_name:'User',email:'test@evsu.edu.ph',role,is_active:true}));},role);
      await page.route('**/api/**',route=>{if(route.request().url().includes('/admin/analytics'))adminCalls++;return route.fulfill({json:{success:true,data:{}}});});
      await page.goto(origin+'/admin/analytics-reports');await page.waitForURL(url=>!url.pathname.startsWith('/admin'));
      assert.equal(adminCalls,0);await context.close();
    }
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
});
