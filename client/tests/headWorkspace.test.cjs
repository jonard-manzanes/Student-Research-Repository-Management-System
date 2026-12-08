const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, filename);
require.extensions['.css'] = () => {};
for (const extension of ['.svg', '.png', '.jpg', '.webp']) require.extensions[extension] = module => { module.exports = ''; };
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { MemoryRouter,Routes,Route } = require('react-router');
const { AuthContext } = require('../src/contexts/AuthContextStore.ts');
const AppRoutes = require('../src/routes/AppRoutes.tsx').default;
const pages = Object.fromEntries(['Dashboard','Advisers','Manuscripts','Final_Review','Repository','Analytics','Reports','Notifications','Manuscript_Detail','Profile']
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
  overview:{totalManuscripts:2,approvalRate:50,revisionRate:50,averageReviewHours:12,timedReviews:2},byDomain:[{label:'Not recorded',count:2}],unclassified:[],
  usage:{views:3,downloads:2,mostViewed:[{id:102,label:'Stored education manuscript',count:3}],mostDownloaded:[{id:102,label:'Stored education manuscript',count:2}],byMonth:[{label:'2025-02',views:1,downloads:0},{label:'2026-03',views:2,downloads:2}]},
  byStatus:[{label:'approved',count:1},{label:'under_department_head_review',count:1}],byDepartment:[{label:'Department',count:2}],byKeyword:[{label:'methods',count:1}],
  submissionTrend:[{label:'2025-02',count:1}],approvalTrend:[{label:'2026-10',count:1}],adviserWorkload:dashboard.adviserWorkload.map(row=>({...row,completedReviews:1,averageReviewHours:12})),missingMetrics:[]};
const report={...analytics,approvedByProgram:[{label:'Education',count:1}],generatedAt:'2026-10-10T10:00:00Z',appliedFilters:{}};
const detail={...records[0],academic_year:null,research_type:null,reviews:[{id:1,reviewer_role:'adviser',reviewer_name:'Actual Adviser',decision:'approved',remarks:'Stored review feedback',version_number:1,reviewed_at:'2026-10-01'}],revisions:[],
  versions:[{id:10,version_number:2,file_name:'new.pdf',status:'submitted',created_at:'2026-10-10',uploaded_by_name:'Lead Author'},
    {id:9,version_number:1,file_name:'old.pdf',status:'submitted',created_at:'2026-10-01',uploaded_by_name:'Lead Author'}],similarityReports:[],repositoryAccess:null,publicationStatus:null};
test('analytics show four metrics, verified domains, five current stages and recorded usage without legacy dashboard charts',()=>{
  const markup=render(pages.Analytics,{resource:{data:{...analytics,unclassified:[{id:101,title:'Unclassified research'}],byDomain:[{label:'Energy',count:1},{label:'Not recorded',count:1}]}}});
  assert.equal(markup.split('head-summary-card').length-1,4);
  for(const label of ['Total Manuscripts','Approval Rate','Revision Rate','Average Review Time','50.0%','12.0 hours','Pending Department Head Review','Approved','Completed reviews','Revision requests','Average turnaround','Record a research domain','Unclassified research','Total manuscript views','Total manuscript downloads','Most viewed manuscripts','Most downloaded manuscripts','Show all programs','Show all statuses','Advanced Filters'])assert(markup.includes(label),label);
  assert(!markup.includes('student-summary-helper'));
  assert(!markup.includes('Adviser Revision Required'));
  assert(markup.includes('analytics-stacked-bar'));assert(markup.includes('analytics-legend'));
  assert.match(markup, /<details class="analytics-usage-disclosure"><summary>Repository usage/);
  assert.match(markup, /<details class="analytics-advanced-filters"><summary>Advanced Filters/);
  assert(!markup.includes('Approval trend'));assert(!markup.includes('Research keywords'));assert(!markup.includes('head-filter-status'));
  assert(markup.includes('aria-sort="ascending"'));assert(markup.includes('head-table-scroll'));
  const empty=render(pages.Analytics,{resource:{data:{...analytics,overview:{totalManuscripts:0,approvalRate:null,revisionRate:null,averageReviewHours:null,timedReviews:0},adviserWorkload:[],byDomain:[],usage:{views:0,downloads:0,mostViewed:[],mostDownloaded:[],byMonth:[]}}}});
  assert(empty.includes('No eligible records'));assert(empty.includes('No advisers are associated'));assert(!empty.includes('analytics-usage-disclosure'));
  assert(!empty.includes('Most viewed manuscripts'));assert(empty.includes('No research domains recorded.'));
});
test('adviser sort controls support stable ascending and descending numeric and name order without mutating records',()=>{
  const {sortAdviserWorkload,formatReviewTurnaround}=require('../src/utils/departmentAnalytics.ts');
  const rows=[{id:2,name:'Z Adviser',totalManuscripts:4,pendingReviews:1},{id:1,name:'A Adviser',totalManuscripts:2,pendingReviews:3}];
  assert.deepEqual(sortAdviserWorkload(rows,'name',true).map(row=>row.id),[1,2]);
  assert.deepEqual(sortAdviserWorkload(rows,'name',false).map(row=>row.id),[2,1]);
  assert.deepEqual(sortAdviserWorkload(rows,'totalManuscripts',false).map(row=>row.id),[2,1]);
  assert.deepEqual(sortAdviserWorkload(rows,'pendingReviews',false).map(row=>row.id),[1,2]);
  assert.deepEqual(rows.map(row=>row.id),[2,1]);
  assert.equal(formatReviewTurnaround(null),'Not recorded');assert.equal(formatReviewTurnaround(0),'0.0 minutes');assert.equal(formatReviewTurnaround(48),'2.0 days');
});
test('all existing head routes and the private research details route retain navigation and authenticated identity',()=>{
  for (const [path,heading] of [
    ['/head',null],['/head/manuscripts','Department manuscripts'],['/head/approvals','Pending final approvals'],
    ['/head/manuscripts/101','Manuscript Details'],['/head/repository','Departmental research repository'],['/head/repository/102','Manuscript Details'],
    ['/head/analytics','Department analytics'],['/head/reports','Research Reports'],['/head/notifications','Notifications'],['/head/profile','My Profile'],
  ]) {
    const markup=render(AppRoutes,{},path);
    if (heading) assert(new RegExp('<h1[^>]*>' + heading + '</h1>').test(markup),path);
    else assert(!markup.includes('Department head dashboard'),path);
    assert(markup.includes('class="workspace-role">Department Head</span>'),path);
    for(const destination of ['/head/manuscripts','/head/advisers','/head/repository','/head/analytics','/head/notifications','/head/profile'])assert(markup.includes('href="' + destination + '"'),path);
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
    assert(markup.includes(name==='Reports' ? 'Loading report filters' : 'Loading department information'),name);
    assert(!markup.includes('Stored energy manuscript'),name);
    assert(!markup.includes('0 research records found'),name);
  }
});
test('loading, errors and empty successful datasets remain distinct',()=>{
  for(const name of ['Dashboard','Manuscripts','Final_Review','Repository','Analytics','Reports','Notifications']) {
    const pending=render(pages[name],{resource:{isLoading:true}});
    assert(pending.includes(name==='Reports' ? 'Loading report filters' : 'Loading department information'),name);
    const failed=render(pages[name],{resource:{error:'Connection unavailable',onRetry(){}}});
    assert(failed.includes('Connection unavailable'),name);assert(failed.includes(name==='Reports' ? 'Retry filters' : 'Try again'),name);
  }
  const emptyList={...listing,items:[],pagination:{...pagination,total:0,totalPages:0}};
  assert(render(pages.Manuscripts,{resource:{data:emptyList}}).includes('No department manuscripts'));
  assert(render(pages.Repository,{resource:{data:emptyList}}).includes('No approved research records'));
  assert(render(pages.Notifications,{resource:{data:{items:[],pagination:emptyList.pagination,unreadCount:0}}}).includes('No notifications'));
  assert(render(pages.Analytics,{resource:{data:{...analytics,overview:{...analytics.overview,totalManuscripts:0}}}}).includes('No research records match'));
});
test('manuscript table displays server records with one details action each and server pagination',()=>{
  const markup=render(pages.Manuscripts,{resource:{data:{...listing,pagination:{...pagination,total:21,totalPages:3}}}});
  assert(markup.includes('Lead Author, Group Member'));
  assert.equal(markup.split('>View<').length-1,1);
  assert.equal(markup.split('>Review<').length-1,1);
  assert(markup.includes('href="/head/manuscripts/101"'));
  assert(markup.includes('21 manuscripts'));
  assert(markup.includes('aria-label="Page 3"'));
  assert(markup.includes('Academic Unit'));
  assert(!markup.includes('Open final review'));
  const queue=render(pages.Final_Review,{resource:{data:{...listing,items:[records[0]]}}});
  assert(queue.includes('Stored energy manuscript'));
  assert(!queue.includes('Stored education manuscript'));
});
test('dashboard and analytics use server aggregates rather than counting one page of records',()=>{
  const markup=render(pages.Dashboard,{resource:{data:{...dashboard,summary:{...summary,activeManuscripts:27}}}});
  assert(markup.includes('head-summary-value">27<'));
  assert(!markup.includes('Stored Adviser'));
  assert(render(pages.Advisers,{resource:{data:dashboard}}).includes('Stored Adviser'));
  assert(markup.includes('2 unread'));
  assert(markup.includes('Recent Activity'));
  const charts=render(pages.Analytics,{resource:{data:analytics}});
  for(const label of ['Research output by program','Research output trends','Manuscript status distribution','Research domain distribution','Adviser workload','Repository usage','Approval Rate','Revision Rate'])assert(charts.includes(label));
  assert(charts.includes('head-chart-track'));
  assert(charts.includes('No research domains recorded for 2 manuscripts.'));
});
test('private repository cards navigate to authenticated research details and show recorded approval year',()=>{
  const markup=render(pages.Repository,{resource:{data:{...listing,items:[records[1]]}}});
  assert(markup.includes('Stored education manuscript'));
  assert(markup.includes('href="/head/repository/102"'));
  assert(markup.includes('institutional sign-in'));
  assert(markup.includes('Browse approved and archived department research.'));
  assert(!markup.includes('Department only'));
  assert(markup.includes('2026'));
  assert(markup.includes('Approved'));
  assert(markup.includes('>View<'));
  assert(!markup.includes('href="/explore/'));
});
test('notifications preserve real read states and expose supported idempotent read controls',()=>{
  const items=[{id:1,event_id:'notification-1',title:'Unread notice',description:'Stored message',is_read:0,created_at:'2026-10-10',manuscript_id:101},
    {id:2,event_id:'notification-2',title:'Read notice',description:'Read message',is_read:1,created_at:null,manuscript_id:null}];
  const markup=render(pages.Notifications,{resource:{data:{items,pagination,unreadCount:1}}});
  assert(markup.includes('notification-unread'));
  assert(markup.includes('Stored message'));
  assert(markup.includes('href="/head/manuscripts/101"'));
  assert.equal(markup.split('>Mark as read<').length-1,1);
  assert(markup.includes('Mark all as read'));
  assert(markup.includes('2 notifications'));
});
test('head detail preserves history and actual version PDF actions; repository mode has no review actions',()=>{
  const markup=render(pages.Manuscript_Detail,{resource:{data:detail}});
  assert(markup.includes('review-detail-grid'));
  assert(markup.includes('review-document-column'));
  assert(markup.includes('review-detail-aside'));
  assert(markup.indexOf('PDF manuscript') < markup.indexOf('Review Actions'));
  assert(markup.includes('>Approve<'));
  assert(markup.includes('Request Revisions'));
  assert(markup.includes('aria-expanded="false"'));
  assert(!markup.includes('id="head-revision-form"'));
  assert(markup.includes('Stored review feedback'));
  assert.equal(markup.split('>Download PDF<').length-1,1);
  assert.equal(markup.split('>Download<').length-1,0);
  assert.equal(markup.split('>Preview<').length-1,0);
  assert(markup.includes('new.pdf'));
  assert(markup.includes('Lead Author'));
  const readonly=render(pages.Manuscript_Detail,{resource:{data:{...detail,permissions:{canEditDraft:false,canReview:false}}}});
  assert(!readonly.includes('>Approve<'));
  const research=render(pages.Manuscript_Detail,{resource:{data:detail},repository:true});
  assert(!research.includes('>Approve<'));
  assert(!research.includes('Request Revisions'));
  assert(research.includes('Institutional'));
  assert(!research.includes('Department only'));
  assert(research.includes('Authors:'));
  assert(research.includes('Abstract and keywords'));
  assert(research.includes('Research Document'));
  assert(!research.includes('<dt>Department</dt>'));
  assert(!research.includes('<dt>Adviser</dt>'));
  assert(!research.includes('<h2>Manuscript information</h2>'));
  assert(research.indexOf('aria-label="Breadcrumb"') < research.indexOf('<h1>'));
});
test('reports show the default selection and loading state before the automatic request resolves',()=>{
  const markup=render(pages.Reports,{resource:{data:report}});
  assert(markup.includes('Accreditation Summary Report'));
  assert(!markup.includes('<h2>Research Output Reports</h2>'));
  assert(!markup.includes('Export PDF'));assert(!markup.includes('Export Excel'));
  for (const [type, title] of [['output','Research Output Report'],['workload','Adviser Workload Report'],['review','Manuscript Review Report'],['usage','Repository Usage Report']]) {
    const selected=render(pages.Reports,{resource:{data:report}},'/head/reports?type='+type+'&programId=2&status=approved');
    assert(selected.includes(title));
    assert(!selected.includes('<h2>Accreditation Reports</h2>'));
    assert(!selected.includes('Export PDF'));
    assert(selected.includes('value="2" selected=""'));
  }
  assert(markup.includes('Generate Report'));assert(!markup.includes('Report selection'));
  assert(markup.includes('Loading report'));
  assert(!markup.includes('Select a report type and generate'));
  assert(markup.includes('2025-2026'));
  assert(markup.includes('Custom start date'));assert(markup.includes('Advanced Filters'));
});

test('reports automatically request the default and changed filters and cancel obsolete requests',async()=>{
  const api=require('../src/services/headWorkspaceService.ts');
  const resources=require('../src/hooks/useHeadResource.ts');
  const originals={effect:React.useEffect,load:api.generateHeadReport,resource:resources.useHeadResource};
  let effects=[];
  const calls=[];
  React.useEffect=effect=>{effects.push(effect);};
  resources.useHeadResource=()=>({data:filters,isLoading:false});
  api.generateHeadReport=async(token,query,signal)=>{
    calls.push({token,query,signal});
    return new Promise(()=>{});
  };
  const mount=async(path)=>{
    effects=[]; render(pages.Reports,{},path);
    const cleanup=effects.map(effect=>effect()).filter(Boolean);
    await Promise.resolve();
    return ()=>cleanup.forEach(fn=>fn());
  };
  try {
    let cleanup=await mount('/head/reports');
    assert.equal(calls[0].query.type,'accreditation');assert.equal(calls[0].query.page,1);
    cleanup();assert(calls[0].signal.aborted);
    cleanup=await mount('/head/reports?type=workload&period=custom&programId=2&academicYear=2025-2026&from=2026-01-01&to=2026-10-01');
    assert.deepEqual(calls[1].query,{type:'workload',period:'custom',programId:'2',academicYear:'2025-2026',from:'2026-01-01',to:'2026-10-01',page:1});
    assert.equal(calls[1].token,'head-token');cleanup();assert(calls[1].signal.aborted);
    cleanup=await mount('/head/reports?period=custom&from=2026-01-01');
    assert.equal(calls.length,2,'incomplete date ranges wait for both dates');cleanup();
  } finally {
    React.useEffect=originals.effect;api.generateHeadReport=originals.load;resources.useHeadResource=originals.resource;
  }
});

test('generated report previews retain real rows, concise metadata and both exports, and disable stale or busy actions',()=>{
  const {HeadReportPreview}=require('../src/components/workspace/HeadReportPreview.tsx');
  const preview={reportId:'a'.repeat(32),reportType:'accreditation',reportTitle:'Accreditation Summary Report',periodLabel:'2026-01-01 to 2026-12-31',department:{id:1,name:'Recorded Department'},generatedAt:'2026-10-12T12:00:00Z',metrics:[{label:'Total manuscripts',value:31}],pagination:{page:1,pageSize:25,total:31,totalPages:2},
    detailTable:{title:'Supporting manuscripts',columns:[{key:'title',label:'Manuscript title'},{key:'authors',label:'Authors'}],rows:[{id:1,cells:['Recorded research title','Recorded Author']}]},secondaryTables:[]};
  const props={report:preview,stale:false,busy:false,exporting:'',onExport(){},onPage(){}};
  const markup=render(HeadReportPreview,props);
  for(const text of ['Eastern Visayas State University','Ormoc Campus','Recorded Department','2026-01-01 to 2026-12-31','Recorded research title','Recorded Author','Export PDF','Export Excel','aria-label="Page 2"'])assert(markup.includes(text),text);
  const stale=render(HeadReportPreview,{...props,stale:true});assert(stale.includes('The preview does not match the selected filters'));assert(markup.includes('Program: All department programs'));assert(markup.includes('<details class="head-report-secondary"')||!preview.secondaryTables.length);
  const updating=render(HeadReportPreview,{...props,stale:true,busy:true});assert(updating.includes('Updating report for the selected filters'));
  assert.match(stale,/disabled=""[^>]*>Export PDF/);assert.match(stale,/disabled=""[^>]*>Export Excel/);assert.match(stale,/<fieldset[^>]*disabled=""/);
  const empty=render(HeadReportPreview,{...props,report:{...preview,metrics:[{label:'Total manuscripts',value:0}],pagination:{...preview.pagination,total:0}}});
  assert(empty.includes('No records match these filters.'));assert(!empty.includes('<table'));assert(empty.includes('head-summary-card'));assert(empty.includes('Total manuscripts'));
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
  assert(!markup.includes('Department research'));assert(!markup.includes('Research keywords'));assert(markup.includes('analytics-columns-plot'));
  assert(markup.indexOf('Feb 2025')<markup.indexOf('Mar 2026'));
 });

test('head review details use breadcrumbs, compact workflow metadata and the required sidebar order', () => {
  const markup = render(pages.Manuscript_Detail, { resource: { data: { ...detail, versions: [...detail.versions].reverse() } } });
  assert(markup.includes('aria-label="Breadcrumb"'));
  assert(!markup.includes('Back to department manuscripts'));
  assert(!markup.includes('before making a final decision'));
  assert(markup.includes('head-review-can-act'));
  assert(markup.includes('Department head review'));
  assert(markup.includes('head-header-version">Version 2'));
  const headings = ['Review Actions','Manuscript Information','Review History'];
  for (let index = 1; index < headings.length; index++) assert(markup.indexOf(headings[index-1]) < markup.indexOf(headings[index]));
  assert(!markup.includes('>Version History<'));
  assert(!markup.includes('Select manuscript version'));
  assert(markup.includes('title="new.pdf"'));
  assert(!markup.includes('aria-label="Preview PDF: old.pdf"'));
  assert(markup.includes('Actual Adviser'));
  assert(markup.includes('Stored review feedback'));
  assert(markup.includes('Analysis &amp; Insights'));
  assert(markup.includes('No analysis results recorded.'));
  const readonly = render(pages.Manuscript_Detail, { resource: { data: { ...detail, status:'approved', permissions:{ canEditDraft:false, canReview:false } } } });
  assert(!readonly.includes('head-review-can-act'));
  assert(!readonly.includes('>Approve<'));
  assert(!readonly.includes('Review Actions'));
  assert(!readonly.includes('No review action is available'));
});

test('head history consolidates matching revision decisions and preserves unmatched requests and analysis records', () => {
  const review = { id:91, reviewer_id:9, reviewer_role:'department_head', reviewer_name:'Recorded Head', decision:'revision_required', remarks:'Clarify the analysis', version_number:2, reviewed_at:'2026-10-10', created_at:'2026-10-10' };
  const revision = { id:92, manuscript_version_id:10, requested_by:9, reviewer_role:'department_head', reviewer_name:'Recorded Head', remarks:review.remarks, due_date:'2026-10-20', status:'pending', created_at:review.created_at };
  const markup = render(pages.Manuscript_Detail, { resource: { data: { ...detail, reviews:[review], revisions:[revision], similarityReports:[{ id:93, manuscript_version_id:10, similarity_percentage:0, status:'completed', generated_at:'2026-10-10' }] } } });
  assert.equal(markup.split('head-history-heading').length-1,1);
  assert.equal(markup.split('Clarify the analysis').length-1,1);
  assert(markup.includes('Revision pending'));
  assert(markup.includes('Recorded Head'));
  assert(markup.includes('0%'));
  const empty = render(pages.Manuscript_Detail, { resource: { data: { ...detail, reviews:[], revisions:[] } } });
  assert(empty.includes('No reviews or revision requests recorded.'));
});

test('head history uses independent native accordions collapsed by default and preserves full feedback', () => {
  const feedback = '1. Explain methods.\n2. Include evidence.\n\nKeep this paragraph.';
  const older = { id:71, reviewer_role:'adviser', reviewer_name:'Earlier Adviser', decision:'approved', remarks:'Earlier feedback', version_number:1, reviewed_at:'2026-10-01' };
  const newer = { ...older, id:72, reviewer_role:'department_head', reviewer_name:'Latest Head', decision:'revision_required', remarks:feedback, version_number:2, reviewed_at:'2026-10-10' };
  const markup = render(pages.Manuscript_Detail, { resource: { data: { ...detail, reviews:[older,newer] } } });
  assert.equal((markup.match(/<details class="head-review-accordion">/g) || []).length,2);
  assert(!markup.includes('<details open'));
  assert(!markup.includes('name="head-review'));
  assert(markup.indexOf('Department Head Review') < markup.indexOf('Adviser Review'));
  assert(markup.includes(feedback));
  assert(markup.includes('head-history-reviewer">Latest Head'));
  assert(!markup.includes('Uploaded Oct'));
  assert(!markup.includes('>Download<'));
  assert(markup.includes('>Download PDF<'));
});

test('PDF viewer uses latest version without a selector and preserves current_version', async () => {
  const { HeadManuscriptPdf } = require('../src/components/workspace/HeadManuscriptPdf.tsx');
  const { HeadVersionPdf } = require('../src/components/workspace/HeadVersionPdf.tsx');
  const pdfHook = require('../src/hooks/useManuscriptPdf.ts');
  const api = require('../src/services/headWorkspaceService.ts');
  const originals = { state:React.useState, callback:React.useCallback, effect:React.useEffect, event:React.useEffectEvent, hook:pdfHook.useManuscriptPdf, api:api.getHeadManuscriptPdf };
  const requests = [];
  React.useCallback = callback => callback;
  React.useEffect = () => {};
  React.useEffectEvent = callback => callback;
  api.getHeadManuscriptPdf = async (token,id,versionId) => { requests.push({token,id,versionId}); return new Blob(['PDF'],{type:'application/pdf'}); };
  pdfHook.useManuscriptPdf = (token,id,filename,versionId,loadFile) => ({ previewUrl:'blob:version-'+versionId, loading:null, error:'', loadPdf:() => loadFile(token,id) });
  const manuscript = { ...detail, versions:[...detail.versions].reverse() };
  try {
    const initial = HeadManuscriptPdf({manuscript,token:'head-session'});
    assert.equal(initial.props.version.id,10);
    assert.equal(initial.props.versionSelector,undefined);
    assert.equal(initial.props.version.file_name,'new.pdf');
    const viewer = HeadVersionPdf(initial.props);
    const controls = viewer.props.children[0].props.children[1];
    await controls.props.children.props.onClick();
    assert.deepEqual(requests,[{token:'head-session',id:101,versionId:10}]);
    assert.equal(viewer.props.children[2].props.src,'blob:version-10#toolbar=0&navpanes=0&view=FitH');
    assert.equal(manuscript.current_version,2);
  } finally {
    React.useState=originals.state; React.useCallback=originals.callback; React.useEffect=originals.effect; React.useEffectEvent=originals.event;
    pdfHook.useManuscriptPdf=originals.hook; api.getHeadManuscriptPdf=originals.api;
  }
});

test('head notification controls update all three filters, reset pagination and refresh after read actions', async()=>{
  const router=require('react-router'), authHook=require('../src/hooks/useAuth.ts'), resources=require('../src/hooks/useHeadResource.ts'), api=require('../src/services/headWorkspaceService.ts');
  const {NotificationFilters}=require('../src/components/student/NotificationUI.tsx');
  const old={state:React.useState,ref:React.useRef,callback:React.useCallback,params:router.useSearchParams,auth:authHook.useAuth,resource:resources.useHeadResource,mark:api.markHeadNotificationsRead};
  const changes=[],calls=[],states=[]; let refreshes=0,finish;
  React.useState=initial=>[initial,value=>states.push(value)];React.useRef=value=>({current:value});React.useCallback=callback=>callback;
  router.useSearchParams=()=>[new URLSearchParams('state=unread&page=3'),next=>changes.push(new URLSearchParams(next))];
  authHook.useAuth=()=>({token:'head-token'});
  resources.useHeadResource=()=>({data:{items:[],pagination:{...pagination,page:3},unreadCount:2},onRetry:()=>refreshes++});
  api.markHeadNotificationsRead=(token,id)=>{calls.push({token,id});return new Promise(resolve=>{finish=resolve;});};
  const find=(node,predicate)=>{
    if(!node||typeof node!=='object')return undefined;
    if(predicate(node))return node;
    for(const child of React.Children.toArray(node.props?.children)){const result=find(child,predicate);if(result)return result;}
  };
  try{
    const filename=require.resolve('../src/pages/department_head/Notifications.tsx');
    const cached=require.cache[filename];delete require.cache[filename];
    const Module=require('module'),originalLoad=Module._load;
    Module._load=function(name,...args){if(name==='react-router')return {...router,useSearchParams:()=>[new URLSearchParams('state=unread&page=3'),next=>changes.push(new URLSearchParams(next))]};return originalLoad.call(this,name,...args);};
    let Component;try{Component=require(filename).default;}finally{require.cache[filename]=cached;Module._load=originalLoad;}
    const tree=Component({});
    const filters=find(tree,node=>node.type===NotificationFilters);
    for(const value of ['all','unread','read']){filters.props.onChange(value);assert.equal(changes.at(-1).get('state'),value);assert.equal(changes.at(-1).has('page'),false);}
    const markAll=find(tree,node=>node.props?.children==='Mark all as read');
    markAll.props.onClick();markAll.props.onClick();assert.equal(calls.length,1,'duplicate clicks issue one mutation');
    assert.deepEqual(calls[0],{token:'head-token',id:undefined});finish({updated:2,unreadCount:0});
    await Promise.resolve();await Promise.resolve();
    assert.equal(refreshes,1);assert.equal(changes.at(-1).get('page'),'1');
    api.markHeadNotificationsRead=async()=>{throw new Error('Offline');};markAll.props.onClick();
    await Promise.resolve();await Promise.resolve();assert(states.includes('Offline'));assert.equal(refreshes,1,'failed mutations do not refresh as successful');
  }finally{
    React.useState=old.state;React.useRef=old.ref;React.useCallback=old.callback;router.useSearchParams=old.params;authHook.useAuth=old.auth;resources.useHeadResource=old.resource;api.markHeadNotificationsRead=old.mark;
  }
});
