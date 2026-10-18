const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),ts=require("typescript");
require.extensions[".ts"]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const api=require("../src/services/headWorkspaceService.ts");
const {MANUSCRIPTS_CHANGED_EVENT}=require("../src/services/manuscriptService.ts");
test('research-domain metadata uses the authenticated Head endpoint and reports API failures',async()=>{
  const previous=global.fetch,calls=[];
  global.fetch=async(url,options)=>{calls.push({url:String(url),options});return new Response(JSON.stringify({success:true,data:{id:101,research_domain:'Energy'}}));};
  try{
    const data=await api.setHeadResearchDomain('head-token',101,'Energy');
    assert.equal(data.research_domain,'Energy');assert(calls[0].url.endsWith('/analytics/manuscripts/101/domain'));
    assert.equal(calls[0].options.method,'PATCH');assert.equal(calls[0].options.headers.Authorization,'Bearer head-token');
    assert.deepEqual(JSON.parse(calls[0].options.body),{researchDomain:'Energy'});
    global.fetch=async()=>new Response(JSON.stringify({success:false,message:'Manuscript not found.'}),{status:404});
    await assert.rejects(()=>api.setHeadResearchDomain('head-token',103,'Energy'),/Manuscript not found/);
  }finally{global.fetch=previous;}
});
test('report generation and snapshot exports preserve selected filters and authenticated cancellation',async()=>{
  const previous=global.fetch,calls=[],controller=new AbortController();
  global.fetch=async(url,options)=>{calls.push({url:String(url),options});return new Response(JSON.stringify({success:true,data:{reportId:'a'.repeat(32)}}));};
  try{
    const generated=await api.generateHeadReport('head-token',{type:'review',period:'custom',from:'2026-01-01',to:'2026-12-31',programId:'2'},controller.signal);
    assert.equal(generated.reportId,'a'.repeat(32));assert(calls[0].url.includes('period=custom'));
    await api.getHeadReportExport('head-token',{type:'review',period:'custom',from:'2026-01-01',to:'2026-12-31',programId:'2',reportId:generated.reportId},'xlsx',controller.signal);
    assert(calls[1].url.includes('reportId='+generated.reportId));
    for(const call of calls){assert.equal(call.options.signal,controller.signal);assert.equal(call.options.headers.Authorization,'Bearer head-token');assert.equal(call.options.cache,'no-store');}
  }finally{global.fetch=previous;}
});
test("head reads encode server filters, preserve auth/cancellation and never use student or adviser endpoints",async()=>{
  const previous=global.fetch,calls=[];
  const controller=new AbortController();
  global.fetch=async(url,options)=>{calls.push({url:String(url),options});return new Response(JSON.stringify({success:true,data:{}}));};
  try{
    await api.getHeadDashboard("head-token",controller.signal);
    await api.getHeadManuscripts("head-token",{search:"a & b",status:"approved",programId:"2",page:3},controller.signal);
    await api.getHeadRepository("head-token",{year:"2026",status:"archived"},controller.signal);
    await api.getHeadManuscript("head-token","101",false,controller.signal);
    await api.getHeadManuscript("head-token","102",true,controller.signal);
    await api.getHeadAnalytics("head-token",{from:"2026-01-01"},controller.signal);
    await api.getHeadReports("head-token",{type:"program",academicYear:"2026-2027"},controller.signal);
    await api.getHeadNotifications("head-token","unread",2,controller.signal);
    await api.getHeadProfile("head-token",controller.signal);
    assert.equal(calls.length,9);
    for(const call of calls){assert(call.url.startsWith("http://localhost:5000/api/head/"));assert.equal(call.options.headers.Authorization,"Bearer head-token");assert.equal(call.options.signal,controller.signal);assert.equal(call.options.cache,"no-store");}
    assert(calls[1].url.includes("search=a+%26+b"));assert(calls[1].url.includes("page=3"));
    assert(calls[4].url.endsWith("/repository/102"));
    assert(calls[7].url.includes("state=unread"));
  }finally{global.fetch=previous;}
});
test("review and notification mutations invalidate only after success and preserve the exact reviewed version",async()=>{
  const oldFetch=global.fetch,oldWindow=global.window;
  global.window=new EventTarget();
  let manuscriptChanges=0,notificationChanges=0,calls=[];
  window.addEventListener(MANUSCRIPTS_CHANGED_EVENT,()=>manuscriptChanges++);
  window.addEventListener(api.HEAD_NOTIFICATIONS_CHANGED_EVENT,()=>notificationChanges++);
  global.fetch=async(url,options)=>{calls.push({url:String(url),options});return new Response(JSON.stringify({success:true,data:{status:"approved",updated:1}}));};
  try{
    await api.applyHeadDecision("head-token",101,2,{revision:false});
    assert.equal(manuscriptChanges,1);assert.equal(notificationChanges,0);
    assert.deepEqual(JSON.parse(calls[0].options.body),{currentVersion:2});
    await api.applyHeadDecision("head-token",101,3,{revision:true,remarks:"Stored feedback",dueDate:"2099-12-01"});
    assert(calls[1].url.endsWith("/request-revision"));assert.deepEqual(JSON.parse(calls[1].options.body),{currentVersion:3,remarks:"Stored feedback",dueDate:"2099-12-01"});
    await api.applyHeadDecision("head-token",101,4,{revision:false,remarks:"Approval note"});
    assert(calls[2].url.endsWith("/approve"));assert.deepEqual(JSON.parse(calls[2].options.body),{currentVersion:4,remarks:"Approval note"});
    calls.splice(2,1);manuscriptChanges--;
    await api.markHeadNotificationsRead("head-token",14);
    await api.markHeadNotificationsRead("head-token");
    assert(calls[2].url.endsWith("/notifications/14/read"));assert.equal(calls[2].options.method,"PATCH");
    assert(calls[3].url.endsWith("/notifications/read-all"));assert.equal(notificationChanges,2);
    global.fetch=async()=>new Response(JSON.stringify({success:false,message:"Stale review"}),{status:409});
    await assert.rejects(()=>api.applyHeadDecision("head-token",101,2,{revision:false}),/Stale review/);
    assert.equal(manuscriptChanges,2);assert.equal(notificationChanges,2);
  }finally{global.fetch=oldFetch;global.window=oldWindow;}
});
test("PDF and report downloads use protected exact-version or filtered export APIs",async()=>{
  const previous=global.fetch,calls=[];
  global.fetch=async(url,options)=>{calls.push({url:String(url),options});return new Response("%PDF-test", { headers: { "Content-Type": "application/pdf" } });};
  try{
    assert.equal(await(await api.getHeadManuscriptPdf("head-token",101,12)).text(),"%PDF-test");
    await api.getHeadManuscriptPdf("head-token",102,17,true);
    await api.getHeadReportExport("head-token",{type:"approved",programId:"2"},"xlsx");
    assert(calls[0].url.endsWith("/manuscripts/101/file?versionId=12"));
    assert(calls[1].url.endsWith("/repository/102/file?versionId=17"));
    assert(calls[2].url.includes("/reports/export/xlsx?type=approved&programId=2"));
    for(const type of ['accreditation','output','status','approved','program']) {
      for(const format of ['pdf','xlsx']) {
        await api.getHeadReportExport('head-token',{type,programId:'2',academicYear:'2025-2026',status:'approved',from:'2026-01-01',to:'2026-10-10'},format);
        const exported=new URL(calls[calls.length-1].url);
        assert(exported.pathname.endsWith('/reports/export/'+format));
        for(const [key,value] of Object.entries({type,programId:'2',academicYear:'2025-2026',status:'approved',from:'2026-01-01',to:'2026-10-10'})) assert.equal(exported.searchParams.get(key),value);
      }
    }
    for(const call of calls)assert.equal(call.options.headers.Authorization,"Bearer head-token");
  }finally{global.fetch=previous;}
});
test("head read failures retain session expiry, unreadable response and abort behavior",async()=>{
  const previous=global.fetch,oldWindow=global.window;
  global.window=new EventTarget();
  let expired=0;window.addEventListener("auth:session-expired",()=>expired++);
  try{
    await assert.rejects(()=>api.getHeadDashboard(null),/sign in again/);
    global.fetch=async()=>new Response(JSON.stringify({success:false,message:"Expired"}),{status:401});
    await assert.rejects(()=>api.getHeadDashboard("token"),/Expired/);assert.equal(expired,1);
    global.fetch=async()=>new Response("invalid");
    await assert.rejects(()=>api.getHeadDashboard("token"),/unreadable/);
    const controller=new AbortController();controller.abort();
    const abort=new Error("Aborted");
    global.fetch=async()=>{throw abort;};
    await assert.rejects(()=>api.getHeadDashboard("token",controller.signal),error=>error===abort);
    await assert.rejects(()=>api.getHeadDashboard("token"),/connect to the backend/);
  }finally{global.fetch=previous;global.window=oldWindow;}
});
