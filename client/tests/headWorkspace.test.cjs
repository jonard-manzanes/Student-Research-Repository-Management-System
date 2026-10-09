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
const { MemoryRouter } = require('react-router');
const { AuthContext } = require('../src/contexts/AuthContextStore.ts');
const AppRoutes = require('../src/routes/AppRoutes.tsx').default;
const pages = Object.fromEntries(['Dashboard','Manuscripts','Final_Review','Repository','Analytics','Reports','Notifications','Manuscript_Detail','Profile']
  .map(name => [name,require('../src/pages/department_head/' + name + '.tsx').default]));
const { filterHeadManuscripts, headManuscriptGroups } = require('../src/utils/headWorkspace.ts');
const { filterStudentUpdates } = require('../src/utils/studentNotifications.ts');
const { HeadContentState } = require('../src/components/workspace/HeadUI.tsx');
const auth = {
  user:{id:21,first_name:'Authenticated',last_name:'Head',email:'head@example.invalid',role:'department_head',is_active:true},
  role:'department_head',token:'head-token',isAuthenticated:true,signOut(){},
};
function render(component,props={},path='/head') {
  return renderToStaticMarkup(React.createElement(MemoryRouter,{initialEntries:[path]},
    React.createElement(AuthContext.Provider,{value:auth},React.createElement(component,props))));
}
const records=[
  { id:101,title:'Stored energy manuscript',student_id:1,status:'under_department_head_review',current_version:2,submitted_at:'2025-02-10',program_name:'Engineering',
    adviser_name:'Assigned adviser',members:[{id:1,first_name:'Lead',last_name:'Author'},{id:2,first_name:'Group',last_name:'Member'}],abstract:'Recorded abstract',keywords:'energy',permissions:{canEditDraft:false} },
  { id:102,title:'Stored education manuscript',student_id:2,status:'approved',current_version:1,submitted_at:'2026-03-02',program_name:'Education',members:[{id:3,first_name:'Other',last_name:'Author'}],permissions:{canEditDraft:false} },
  { id:103,title:'Stored revised manuscript',student_id:1,status:'department_head_revision_required',current_version:3,submitted_at:null,program_name:null,members:[],permissions:{canEditDraft:false} },
];
test('all existing Department Head routes render the matching page within unchanged authorized navigation',()=>{
  for (const [path,heading] of [
    ['/head','Department head dashboard'],['/head/manuscripts','Department manuscripts'],['/head/approvals','Pending final approvals'],
    ['/head/manuscripts/101','Manuscript Details'],['/head/repository','Departmental research repository'],
    ['/head/analytics','Department analytics'],['/head/reports','Department reports'],['/head/notifications','Department notifications'],['/head/profile','My Profile'],
  ]) {
    const markup=render(AppRoutes,{},path);
    assert(markup.includes('<h1>' + heading + '</h1>'),path);
    assert(markup.includes('Department Head workspace'),path);
    for(const destination of ['/head/manuscripts','/head/repository','/head/analytics','/head/reports','/head/notifications','/head/profile']) assert(markup.includes('href="' + destination + '"'),path);
    assert(!markup.includes('Institutional impact and community health systems'));
    assert(!markup.includes('Jane Student'));
    assert(!markup.includes('24 active tracks'));
    assert(!markup.includes('8.4%'));
  }
  const profile=render(pages.Profile);
  assert(profile.includes('Authenticated Head'));
  assert(profile.includes('head@example.invalid'));
});
test('unavailable sources are explicit and never render mock records, zero totals or supported export claims',()=>{
  const dashboard=render(pages.Dashboard);
  assert.equal(dashboard.split('head-summary-unavailable').length-1,4);
  assert(dashboard.includes('Manuscripts Requiring Attention'));
  assert(!dashboard.includes('Department priorities'));
  assert(!dashboard.includes('Recent Activity'));
  assert(dashboard.includes('href="/head/manuscripts"'));
  for(const name of ['Manuscripts','Final_Review','Repository','Analytics','Notifications','Manuscript_Detail']) {
    const markup=render(pages[name]);
    assert(markup.includes('Information unavailable'),name);
    assert(!markup.includes('No department manuscripts'),name);
    assert(!markup.includes('0 research records found'),name);
    assert(!markup.includes('>Final approve<'),name);
  }
  const reports=render(pages.Reports);
  assert(reports.includes('Accreditation Reports'));
  assert(reports.includes('Research Output Reports'));
  assert(reports.includes('No academic years available'));
  assert(!reports.includes('Export PDF / XLSX'));
  assert(!reports.includes('Download'));
  const repository=render(pages.Repository);
  assert(repository.includes('Search published research'));
  assert(!repository.includes('View in manuscript list'));
  assert(!repository.includes('href="/head/manuscripts"'));
});
test('loading, database errors and true empty datasets use distinct states without stale statistics',()=>{
  for(const name of ['Dashboard','Manuscripts','Final_Review','Repository','Analytics','Notifications']) {
    const pending=render(pages[name],{resource:{data:records,isLoading:true}});
    assert(pending.includes('Loading department information'),name);
    assert(!pending.includes('Stored energy manuscript'),name);
    const failed=render(pages[name],{resource:{data:records,error:'Connection unavailable',onRetry(){}}});
    assert(failed.includes('Connection unavailable'),name);
    assert(failed.includes('Try again'),name);
    assert(!failed.includes('Stored energy manuscript'),name);
  }
  assert(render(pages.Manuscripts,{resource:{data:[]}}).includes('No department manuscripts'));
  assert(render(pages.Notifications,{resource:{data:[]}}).includes('No notifications'));
  assert(render(pages.Repository,{resource:{data:[]}}).includes('No published research'));
  assert(render(pages.Analytics,{resource:{data:[]}}).includes('No research data'));
});
test('manuscript table preserves titles, all authors, metadata and one details action per record',()=>{
  const markup=render(pages.Manuscripts,{resource:{data:records}});
  assert(markup.includes('<table class="head-manuscript-table">'));
  assert(markup.includes('Lead Author, Group Member'));
  assert(markup.includes('Engineering'));
  assert(markup.includes('Stored energy manuscript'));
  assert.equal(markup.split('>View Details<').length-1,3);
  for(const record of records) assert(markup.includes('href="/head/manuscripts/' + record.id + '"'));
  assert(!markup.includes('Open final review'));
  const approvals=render(pages.Final_Review,{resource:{data:records}});
  assert(approvals.includes('Stored energy manuscript'));
  assert(!approvals.includes('Stored education manuscript'));
  assert(!approvals.includes('Stored revised manuscript'));
  assert.deepEqual(filterHeadManuscripts(records,'Group Member','all').map(record=>record.id),[101]);
  assert.deepEqual(filterHeadManuscripts(records,'education','approved').map(record=>record.id),[102]);
  assert.deepEqual(filterHeadManuscripts(records,'education','under_department_head_review'),[]);
});
test('analytics derives every bar and dashboard count from supplied records and omits unavailable activity',()=>{
  assert.deepEqual(headManuscriptGroups(records,'year').map(item=>item.label).sort(),['2025','2026','Submission year not recorded']);
  for(const field of ['program','year','status']) assert.equal(headManuscriptGroups(records,field).reduce((sum,item)=>sum+item.count,0),3);
  const markup=render(pages.Analytics,{resource:{data:records}});
  assert(markup.includes('Research by submission year'));
  assert(markup.includes('Submission year not recorded'));
  assert(markup.includes('head-chart-track'));
  const dashboard=render(pages.Dashboard,{resource:{data:records}});
  assert(dashboard.includes('head-summary-value">3<'));
  assert(dashboard.includes('Stored energy manuscript'));
  assert(dashboard.includes('Stored revised manuscript'));
  assert(!dashboard.includes('Stored education manuscript'));
});
test('repository renders only supplied research metadata and uses existing discovery details rather than review actions',()=>{
  const records=[{id:'published-id',title:'Recorded published research',authors:['Recorded Author'],program:'Recorded Program',year:2024,status:'Public',abstract:'Stored abstract',keywords:['keyword']}];
  const markup=render(pages.Repository,{resource:{data:records}},'/head/repository');
  assert(markup.includes('Recorded published research'));
  assert(markup.includes('Recorded Author'));
  assert(markup.includes('2024'));
  assert(markup.includes('href="/explore/published-id"'));
  assert.equal(markup.split('View Research').length-1,1);
  assert(!markup.includes('Open final review'));
  const filtered=render(pages.Repository,{resource:{data:records}},'/head/repository?q=nonexistent');
  assert(filtered.includes('No matching research'));
  assert(!filtered.includes('Recorded published research'));
});
test('notifications retain recorded read states, messages, timestamps and manuscript navigation without mutation controls',()=>{
  const updates=[
    {event_id:'1',title:'Stored unread notice',description:'Stored message',is_read:0,created_at:'2026-10-10',manuscript_id:101},
    {event_id:'2',title:'Stored read notice',description:'Read message',is_read:1,created_at:null,manuscript_id:null},
    {event_id:'3',title:'Stored unknown state',description:'Unknown message',is_read:null,created_at:null,manuscript_id:null},
  ];
  assert.deepEqual(filterStudentUpdates(updates,'unread').map(item=>item.event_id),['1']);
  assert.deepEqual(filterStudentUpdates(updates,'read').map(item=>item.event_id),['2']);
  const markup=render(pages.Notifications,{resource:{data:updates}});
  assert(markup.includes('head-notification-unread'));
  assert(markup.includes('Stored message'));
  assert(markup.includes('Read state not recorded'));
  assert(markup.includes('href="/head/manuscripts/101"'));
  assert(!markup.includes('Mark as read'));
  assert(markup.includes('>All<')&&markup.includes('>Unread<')&&markup.includes('>Read<'));
});
test('resource state does not fabricate a retry action when no fetch integration exists',()=>{
  const markup=render(HeadContentState,{resource:{error:'Unavailable'},unavailable:'Missing data',children:'Content'});
  assert(!markup.includes('Try again'));
});
