const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, filename);
require.extensions['.css'] = () => {};
require.extensions['.svg'] = module => { module.exports = ''; };
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { MemoryRouter,Routes,Route } = require('react-router');
const { AuthContext } = require('../src/contexts/AuthContextStore.ts');
const AppRoutes = require('../src/routes/AppRoutes.tsx').default;
const pages = Object.fromEntries(['Dashboard','Manuscripts','Final_Review','Repository','Analytics','Reports','Notifications','Manuscript_Detail','Profile']
  .map(name => [name,require('../src/pages/department_head/' + name + '.tsx').default]));
const auth = { user:{id:21,first_name:'Authenticated',last_name:'Head',email:'head@example.invalid',role:'department_head',is_active:true},role:'department_head',token:'head-token',isAuthenticated:true,signOut(){} };
function render(component,props={},path='/head') {
  return renderToStaticMarkup(React.createElement(MemoryRouter,{initialEntries:[path]},
    React.createElement(AuthContext.Provider,{value:auth},React.createElement(component,props))));
}
const records=[
  { id:101,title:'Stored energy manuscript',student_id:1,status:'under_department_head_review',current_version:2,submitted_at:'2025-02-10',program_name:'Engineering',adviser_name:'Assigned adviser',
    members:[{id:1,first_name:'Lead',last_name:'Author'},{id:2,first_name:'Group',last_name:'Member'}],abstract:'Recorded abstract',keywords:'energy',permissions:{canEditDraft:false,canReview:true} },
  { id:102,title:'Stored education manuscript',student_id:2,status:'approved',current_version:1,submitted_at:'2026-03-02',program_name:'Education',research_year:2026,
    members:[{id:3,first_name:'Other',last_name:'Author'}],abstract:'Stored approved abstract',keywords:'["methods"]',permissions:{canEditDraft:false,canReview:false} },
];
const filters={programs:[{id:1,name:'Engineering'},{id:2,name:'Education'}],statuses:['under_department_head_review','approved'],academicYears:['2025-2026'],years:[2026]};
const pagination={page:1,pageSize:10,total:2,totalPages:1};
const listing={items:records,pagination,filters};
const summary={totalManuscripts:2,activeManuscripts:1,pendingFinalReviews:1,approvedManuscripts:1,archivedManuscripts:0,revisionRequests:0};
const dashboard={department:{id:1,name:'Department'},summary,attention:[records[0]],activity:[],unreadCount:2,adviserWorkload:[{id:9,name:'Stored Adviser',totalManuscripts:2,pendingReviews:1,revisionRequests:0}]};
const analytics={department:dashboard.department,summary,filters,byProgram:[{label:'Engineering',count:1},{label:'Education',count:1}],byYear:[{label:'2025',count:1},{label:'2026',count:1}],
  byStatus:[{label:'approved',count:1},{label:'under_department_head_review',count:1}],byDepartment:[{label:'Department',count:2}],byKeyword:[{label:'methods',count:1}],
  submissionTrend:[{label:'2025-02',count:1}],approvalTrend:[{label:'2026-10',count:1}],adviserWorkload:dashboard.adviserWorkload,missingMetrics:['Domains not recorded']};
const report={...analytics,approvedByProgram:[{label:'Education',count:1}],generatedAt:'2026-10-10T10:00:00Z',appliedFilters:{}};
const detail={...records[0],academic_year:null,research_type:null,reviews:[{id:1,reviewer_role:'adviser',reviewer_name:'Actual Adviser',decision:'approved',remarks:'Stored review feedback',version_number:1,reviewed_at:'2026-10-01'}],revisions:[],
  versions:[{id:10,version_number:2,file_name:'new.pdf',status:'submitted',created_at:'2026-10-10',uploaded_by_name:'Lead Author'},
    {id:9,version_number:1,file_name:'old.pdf',status:'submitted',created_at:'2026-10-01',uploaded_by_name:'Lead Author'}],similarityReports:[],repositoryAccess:null,publicationStatus:null};
test('all existing head routes and the private research details route retain navigation and authenticated identity',()=>{
  for (const [path,heading] of [
    ['/head',null],['/head/manuscripts','Department manuscripts'],['/head/approvals','Pending final approvals'],
    ['/head/manuscripts/101','Manuscript Details'],['/head/repository','Departmental research repository'],['/head/repository/102','Manuscript Details'],
    ['/head/analytics','Department analytics'],['/head/reports','Department reports'],['/head/notifications','Department notifications'],['/head/profile','My Profile'],
  ]) {
    const markup=render(AppRoutes,{},path);
    if (heading) assert(markup.includes('<h1>' + heading + '</h1>'),path);
    else assert(!markup.includes('Department head dashboard'),path);
    assert(markup.includes('Department Head workspace'),path);
    for(const destination of ['/head/manuscripts','/head/repository','/head/analytics','/head/reports','/head/notifications','/head/profile'])assert(markup.includes('href="' + destination + '"'),path);
    assert(!markup.includes('Institutional impact and community health systems'));
    assert(!markup.includes('Jane Student'));
    assert(!markup.includes('24 active tracks'));
    assert(!markup.includes('8.4%'));
  }
  assert(render(pages.Profile,{resource:{data:{department_name:'Real Department'}}}).includes('Real Department'));
});
test('all pages fetch through loading state without invented statistics or records',()=>{
  for(const name of ['Dashboard','Manuscripts','Final_Review','Repository','Analytics','Reports','Notifications','Manuscript_Detail']) {
    const markup=render(pages[name]);
    assert(markup.includes('Loading department information'),name);
    assert(!markup.includes('Stored energy manuscript'),name);
    assert(!markup.includes('0 research records found'),name);
  }
});
test('loading, errors and empty successful datasets remain distinct',()=>{
  for(const name of ['Dashboard','Manuscripts','Final_Review','Repository','Analytics','Reports','Notifications']) {
    const pending=render(pages[name],{resource:{isLoading:true}});
    assert(pending.includes('Loading department information'),name);
    const failed=render(pages[name],{resource:{error:'Connection unavailable',onRetry(){}}});
    assert(failed.includes('Connection unavailable'),name);assert(failed.includes('Try again'),name);
  }
  const emptyList={...listing,items:[],pagination:{...pagination,total:0,totalPages:0}};
  assert(render(pages.Manuscripts,{resource:{data:emptyList}}).includes('No department manuscripts'));
  assert(render(pages.Repository,{resource:{data:emptyList}}).includes('No approved research matches'));
  assert(render(pages.Notifications,{resource:{data:{items:[],pagination:emptyList.pagination,unreadCount:0}}}).includes('No notifications'));
  assert(render(pages.Analytics,{resource:{data:{...analytics,summary:{...summary,totalManuscripts:0}}}}).includes('No research records match'));
});
test('manuscript table displays server records with one details action each and server pagination',()=>{
  const markup=render(pages.Manuscripts,{resource:{data:{...listing,pagination:{...pagination,total:21,totalPages:3}}}});
  assert(markup.includes('Lead Author, Group Member'));
  assert.equal(markup.split('>View Details<').length-1,1);
  assert.equal(markup.split('>Review<').length-1,1);
  assert(markup.includes('href="/head/manuscripts/101"'));
  assert(markup.includes('21 manuscripts'));
  assert(markup.includes('Page 1 of 3'));
  assert(markup.includes('Program'));
  assert(!markup.includes('Open final review'));
  const queue=render(pages.Final_Review,{resource:{data:{...listing,items:[records[0]]}}});
  assert(queue.includes('Stored energy manuscript'));
  assert(!queue.includes('Stored education manuscript'));
});
test('dashboard and analytics use server aggregates rather than counting one page of records',()=>{
  const markup=render(pages.Dashboard,{resource:{data:{...dashboard,summary:{...summary,activeManuscripts:27}}}});
  assert(markup.includes('head-summary-value">27<'));
  assert(markup.includes('Stored Adviser'));
  assert(markup.includes('2 unread'));
  assert(markup.includes('Recent Activity'));
  const charts=render(pages.Analytics,{resource:{data:analytics}});
  for(const label of ['Research by program','Research by submission year','Manuscript status','Approval trend','Research keywords'])assert(charts.includes(label));
  assert(charts.includes('head-chart-track'));
  assert(charts.includes('Domains not recorded'));
});
test('private repository cards navigate to authenticated research details and show recorded approval year',()=>{
  const markup=render(pages.Repository,{resource:{data:{...listing,items:[records[1]]}}});
  assert(markup.includes('Stored education manuscript'));
  assert(markup.includes('href="/head/repository/102"'));
  assert(markup.includes('Department only'));
  assert(markup.includes('2026'));
  assert(markup.includes('Approved'));
  assert(markup.includes('View Research'));
  assert(!markup.includes('href="/explore/'));
});
test('notifications preserve real read states and expose supported idempotent read controls',()=>{
  const items=[{id:1,event_id:'notification-1',title:'Unread notice',description:'Stored message',is_read:0,created_at:'2026-10-10',manuscript_id:101},
    {id:2,event_id:'notification-2',title:'Read notice',description:'Read message',is_read:1,created_at:null,manuscript_id:null}];
  const markup=render(pages.Notifications,{resource:{data:{items,pagination,unreadCount:1}}});
  assert(markup.includes('head-notification-unread'));
  assert(markup.includes('Stored message'));
  assert(markup.includes('href="/head/manuscripts/101"'));
  assert.equal(markup.split('>Mark as read<').length-1,1);
  assert(markup.includes('Mark all as read'));
  assert(markup.includes('1 unread'));
});
test('head detail preserves history and actual version PDF actions; repository mode has no review actions',()=>{
  const markup=render(pages.Manuscript_Detail,{resource:{data:detail}});
  assert(markup.includes('Final approve'));
  assert(markup.includes('Return for revision'));
  assert(markup.includes('Stored review feedback'));
  assert.equal(markup.split('>Download PDF<').length-1,2);
  assert.equal(markup.split('>Preview PDF<').length-1,2);
  assert(markup.includes('old.pdf'));
  assert(markup.includes('Lead Author'));
  const readonly=render(pages.Manuscript_Detail,{resource:{data:{...detail,permissions:{canEditDraft:false,canReview:false}}}});
  assert(!readonly.includes('>Final approve<'));
  const research=render(pages.Manuscript_Detail,{resource:{data:detail},repository:true});
  assert(!research.includes('>Final approve<'));
  assert(!research.includes('Return for revision'));
  assert(research.includes('Department only'));
  assert(research.includes('Authors:'));
  assert(research.includes('Abstract and keywords'));
  assert(research.includes('Research Document'));
  assert(!research.includes('<dt>Department</dt>'));
  assert(!research.includes('<dt>Adviser</dt>'));
  assert(!research.includes('<h2>Manuscript information</h2>'));
  assert(research.indexOf('aria-label="Breadcrumb"') < research.indexOf('<h1>'));
});
test('reports retain compact sections and expose real PDF/XLSX controls with supported filters',()=>{
  const markup=render(pages.Reports,{resource:{data:report}});
  assert(markup.includes('Accreditation Reports'));
  assert(!markup.includes('<h2>Research Output Reports</h2>'));
  assert.equal(markup.split('>Export PDF<').length-1,1);
  assert.equal(markup.split('>Export XLSX<').length-1,1);
  for (const [type, title] of [['output','Research Output Reports'],['status','Manuscript Status Summary'],['approved','Approved Research Summary'],['program','Program-level Research Output']]) {
    const selected=render(pages.Reports,{resource:{data:report}},'/head/reports?type='+type+'&programId=2&status=approved');
    assert(selected.includes('<h2>'+title+'</h2>'));
    assert(!selected.includes('<h2>Accreditation Reports</h2>'));
    assert.equal(selected.split('>Export PDF<').length-1,1);
    assert(selected.includes('value="2" selected=""'));
  }
  assert(markup.includes('Export PDF'));
  assert(markup.includes('Export XLSX'));
  assert(markup.includes('2025-2026'));
  assert(markup.includes('Submitted from'));
  assert(markup.includes('not certify accreditation compliance'));
});

 test('dashboard activity is newest first, limited to three and uses plain concise text',()=>{
  const activity=Array.from({length:7},(_,i)=>({event_id:'activity-'+i,manuscript_id:101,title:'**Recorded title '+i+'**',description:'## Revision requested\n'+('**Improve** [methods](https://example.invalid). '.repeat(20)),created_at:'2026-10-0'+(i+1),is_read:null}));
  const markup=render(pages.Dashboard,{resource:{data:{...dashboard,activity}}});
  assert.equal(markup.split('<h3>Revision requested</h3>').length-1,3);
  assert(markup.indexOf('Recorded title 6')<markup.indexOf('Recorded title 5'));
  assert(!markup.includes('Recorded title 3'));assert(!markup.includes('**'));assert(!markup.includes('##'));assert(!markup.includes('https://example.invalid'));
  assert(!markup.includes('Quick access'));assert(!markup.includes('Research overview'));
  assert.equal(markup.split('head-summary-card').length-1,3);
 });
 test('analytics omit department and missing keywords and render chronological trends',()=>{
  const markup=render(pages.Analytics,{resource:{data:{...analytics,byKeyword:[{label:'Not recorded',count:2}],submissionTrend:[{label:'2026-03',count:2},{label:'2025-02',count:1}]}}});
  assert(!markup.includes('Department research'));assert(!markup.includes('Research keywords'));assert(markup.includes('<polyline'));
  assert(markup.indexOf('2025-02')<markup.indexOf('2026-03'));
 });
