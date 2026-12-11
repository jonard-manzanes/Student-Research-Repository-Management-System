import { useCallback, useEffect, useState } from 'react';
import { Eye, Pencil, Upload, History, MessageSquare } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { AdminSearch, AdminSelect, AdminTable, type AdminColumn } from '../../components/admin/AdminUI';
import { AdminListPagination } from '../../components/admin/AdminListControls';
import { RevisionDeadline } from '../../components/student/ManuscriptCard';
import { StudentAdviserAction } from '../../components/student/StudentAdviser';
import { StudentPage, StudentSection } from '../../components/student/StudentUI';
import { Button, LoadingState, ErrorState } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { getStudentManuscripts } from '../../services/manuscriptService';
import type { ManuscriptListQuery, StudentManuscript } from '../../types/studentManuscript';
import { formatManuscriptDate, manuscriptStatusTone } from '../../utils/studentManuscript';
import { repositoryStatusLabel } from '../../utils/adminRepository';
import './my-manuscripts.css';

const statuses: {label:string;value:ManuscriptListQuery['status']}[] = [{label:'All statuses',value:'all'},{label:'Drafts',value:'draft'},{label:'In review',value:'review'},{label:'Revision Required',value:'revision'},{label:'Approved',value:'approved'},{label:'Archived',value:'archived'},{label:'Rejected',value:'rejected'}];
const sorts: {label:string;value:ManuscriptListQuery['sort']}[] = [{label:'Recently updated',value:'updated'},{label:'Newest first',value:'newest'},{label:'Oldest first',value:'oldest'},{label:'Title A-Z',value:'title'}];
export default function My_Manuscript({view='manuscripts'}:{view?:'manuscripts'|'revisions'|'versions'}) {
 const {token}=useAuth();const navigate=useNavigate();
 const [search,setSearch]=useState('');
 const [query,setQuery]=useState<ManuscriptListQuery>({search:'',status:view==='revisions'?'revision':'all',sort:'updated',page:1,pageSize:7});
 useEffect(()=>{const timer=window.setTimeout(()=>setQuery(q=>q.search===search.trim()?q:{...q,search:search.trim(),page:1}),350);return()=>window.clearTimeout(timer);},[search]);
 const load=useCallback((signal:AbortSignal)=>getStudentManuscripts(token,query,signal),[token,query]);
 const {data,error,isLoading,refresh}=useStudentResource(load);
 type Row=Omit<StudentManuscript,'id'> & {id:string};
 const original=(row:Row):StudentManuscript=>({...row,id:Number(row.id)});
 const details=(row:Row)=>'/student/manuscripts/'+row.id+(view==='revisions'?'#revision-requests':'#overview');
 const filtered=Boolean(search || (view!=='revisions' && query.status!=='all') || query.sort!=='updated');
 const columns:AdminColumn<Row>[]=[
  {key:'title',header:'Research Title',className:'admin-cell-title',render:row=><div><strong>{row.title}</strong><span className="admin-subtext">Version {row.current_version}</span></div>},
  {key:'adviser',header:'Adviser',className:'student-manuscript-adviser',render:row=>row.adviser_name || '—'},
  {key:'status',header:'Status',className:'student-manuscript-status-column',render:row=><div className="student-manuscript-status"><span className={'status-badge status-'+manuscriptStatusTone(row.status)}>{repositoryStatusLabel(row.status)}</span>{['revision_required','department_head_revision_required'].includes(row.status) && <RevisionDeadline manuscript={original(row)} />}</div>},
  {key:'date',header:'Date Added',className:'student-manuscript-date',render:row=>formatManuscriptDate(row.submitted_at || row.created_at)},
  {key:'actions',header:'Actions',className:'admin-cell-actions student-manuscript-actions',render:row=><>
   <Link className="button button-quiet button-sm student-icon-action" title={view==='versions'?'View version history':'View manuscript'} aria-label={'View manuscript: '+row.title} to={details(row)}>{view==='versions'?<History size={17} aria-hidden="true"/>:<Eye size={17} aria-hidden="true"/>}</Link>
   {row.permissions.canEditDraft && <Link className="button button-quiet button-sm student-icon-action" title="Edit draft" aria-label={'Edit draft: '+row.title} to={'/student/submit?draft='+row.id}><Pencil size={17} aria-hidden="true"/></Link>}
   {['revision_required','department_head_revision_required'].includes(row.status) && <Link className="button button-quiet button-sm student-icon-action" title="Review requested changes" aria-label={'Review requested changes: '+row.title} to={'/student/manuscripts/'+row.id+'#revision-requests'}><MessageSquare size={17} aria-hidden="true"/></Link>}
  </>},
 ];
 return <StudentPage title={view==='revisions'?'Revision Requests':view==='versions'?'Version History':'My Manuscripts'} description={view==='revisions'?'Review requested changes and open eligible manuscripts for resubmission.':view==='versions'?'Open a manuscript to view its recorded versions and review outcomes.':'Manage your drafts, submissions and review progress.'} action={<><StudentAdviserAction/><Link className="button button-primary" to="/student/submit"><Upload size={16} aria-hidden="true"/>Submit Manuscript</Link></>}>
  <StudentSection title={view==='revisions'?'Manuscripts Requiring Revision':'Manuscript List'} className="student-manuscript-list">
   <form className="head-controls" role="search" onSubmit={e=>{e.preventDefault();setQuery(q=>({...q,search:search.trim(),page:1}));}}>
    <AdminSearch id="student-manuscript-search" label="Search manuscripts" placeholder="Research title" value={search} onChange={setSearch}/>
    {view!=='revisions' && <AdminSelect id="student-manuscript-status" label="Status" value={query.status} onChange={value=>{const status=statuses.find(s=>s.value===value)?.value;if(status)setQuery(q=>({...q,status,page:1}));}} options={statuses}/>}
    <AdminSelect id="student-manuscript-sort" label="Sort by" value={query.sort} onChange={value=>{const sort=sorts.find(s=>s.value===value)?.value;if(sort)setQuery(q=>({...q,sort,page:1}));}} options={sorts}/>
    {filtered && <Button variant="quiet" onClick={()=>{setSearch('');setQuery(q=>({...q,search:'',status:view==='revisions'?'revision':'all',sort:'updated',page:1}));}}>Clear filters</Button>}
   </form>
   {isLoading?<LoadingState label="Loading your manuscripts"/>:error?<><ErrorState title="Unable to load your manuscripts" description={error}/><Button onClick={refresh}>Try again</Button></>:data && <>
    <AdminTable caption="Student manuscripts" columns={columns} rows={data.items.map(row=>({...row,id:String(row.id)}))} onRowClick={row=>navigate(details(row))} empty={filtered?'No manuscripts match your search or filters.':view==='revisions'?'No manuscripts currently require revision.':'No manuscripts yet. Submit your first manuscript to begin.'}/>
    <AdminListPagination id="student-manuscripts" noun="manuscripts" pagination={data.pagination} onPage={page=>setQuery(q=>({...q,page}))} onPageSize={pageSize=>setQuery(q=>({...q,pageSize,page:1}))}/>
   </>}
  </StudentSection>
 </StudentPage>;
}
