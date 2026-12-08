import type { ManuscriptStatus } from '../../types/studentManuscript';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ClipboardCheck } from 'lucide-react';
import { HeadPage } from '../../components/workspace/HeadUI';
import { StudentSection } from '../../components/student/StudentUI';
import { AdminSearch, AdminSelect, AdminTable, type AdminColumn } from '../../components/admin/AdminUI';
import { AdminListPagination } from '../../components/admin/AdminListControls';
import { Button, ErrorState, LoadingState } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { usePagination } from '../../hooks/usePagination';
import { getReviewableManuscripts } from '../../services/adviserReviewService';
import type { AdviserManuscriptRow } from '../../types/adviserReview';
import { formatManuscriptDate, manuscriptStatusTone } from '../../utils/studentManuscript';
import { repositoryStatusLabel } from '../../utils/adminRepository';

type Row = Omit<AdviserManuscriptRow, 'id'> & { id: string };
const columns: AdminColumn<Row>[] = [
  {key:'title',header:'Research Title',className:'admin-cell-title',render:r=><div><Link to={'/adviser/reviews/'+r.id}>{r.title}</Link><span className="admin-subtext">{r.student_name} · Version {r.current_version}</span></div>},
  {key:'unit',header:'Academic Unit',render:r=><div>{r.department_name || '—'}<span className="admin-subtext">{r.program_name || '—'}</span></div>},
  {key:'status',header:'Status',render:r=><span className={'status-badge status-'+manuscriptStatusTone(r.status as ManuscriptStatus)}>{repositoryStatusLabel(r.status)}</span>},
  {key:'date',header:'Submitted',render:r=>formatManuscriptDate(r.submitted_at)},
  {key:'actions',header:'Actions',className:'admin-cell-actions',render:r=><Link className="button button-quiet button-sm head-table-icon-action" to={'/adviser/reviews/'+r.id} title="Review manuscript" aria-label={'Review manuscript: '+r.title}><ClipboardCheck size={17} aria-hidden="true" /></Link>},
];
export default function ManuscriptReviews() {
  const {token}=useAuth();
  const load=useCallback((signal:AbortSignal)=>getReviewableManuscripts(token ?? '',signal),[token]);
  const {data,error,isLoading,refresh}=useStudentResource(load,true);
  const [search,setSearch]=useState(''),[program,setProgram]=useState(''),[sort,setSort]=useState('newest'),[size,setSize]=useState(7);
  const rows=(data ?? []).filter(r=>(!program || r.program_name===program) && [r.title,r.student_name].some(value=>value.toLowerCase().includes(search.trim().toLowerCase()))).sort((a,b)=>sort==='title' ? a.title.localeCompare(b.title) : (sort==='oldest' ? 1 : -1)*((Date.parse(a.submitted_at ?? '') || 0)-(Date.parse(b.submitted_at ?? '') || 0)) || b.id-a.id);
  const {pagination,setPage,pageItems}=usePagination(rows,size);
  useEffect(()=>{const timer=window.setInterval(()=>{if(document.visibilityState==='visible')refresh();},60000);return()=>window.clearInterval(timer);},[refresh]);
  return <HeadPage title="Manuscript Reviews" description="Review research currently assigned to you.">
    <StudentSection title="Manuscript List" className="admin-compact-list">
      <form className="head-controls" role="search" onSubmit={e=>e.preventDefault()}>
        <AdminSearch id="adviser-review-search" label="Search manuscripts" placeholder="Research title or author" value={search} onChange={v=>{setSearch(v);setPage(1);}} />
        <AdminSelect id="adviser-review-program" label="Program" allLabel="All programs" value={program} onChange={v=>{setProgram(v);setPage(1);}} options={[...new Set((data ?? []).map(r=>r.program_name).filter((v):v is string=>Boolean(v)))].sort().map(value=>({value,label:value}))} />
        <AdminSelect id="adviser-review-sort" label="Sort by" value={sort} onChange={v=>{setSort(v);setPage(1);}} options={[{value:'newest',label:'Newest first'},{value:'oldest',label:'Oldest first'},{value:'title',label:'Title A–Z'}]} />
        {(search || program) && <Button variant="quiet" onClick={()=>{setSearch('');setProgram('');setPage(1);}}>Clear filters</Button>}
      </form>
      {isLoading && !data ? <LoadingState label="Loading manuscripts assigned to you" /> : error ? <><ErrorState title="Could not load manuscripts" description={error} /><Button onClick={refresh}>Try again</Button></> : <>
        <AdminTable caption="Manuscripts assigned to you for adviser review" columns={columns} rows={pageItems.map(r=>({...r,id:String(r.id)}))} empty={search || program ? 'No manuscripts match your search or filters.' : 'No manuscripts awaiting review. Assigned manuscripts will appear here when submitted for adviser review.'} />
        <AdminListPagination id="adviser-reviews" noun="manuscripts" pagination={pagination} onPage={setPage} onPageSize={v=>{setSize(v);setPage(1);}} />
      </>}
    </StudentSection>
  </HeadPage>;
}
