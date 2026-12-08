import { useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Eye } from 'lucide-react';
import { HeadPage } from '../../components/workspace/HeadUI';
import { StudentSection } from '../../components/student/StudentUI';
import { AdminSearch, AdminSelect, AdminTable } from '../../components/admin/AdminUI';
import { AdminListPagination } from '../../components/admin/AdminListControls';
import { Button, ErrorState, LoadingState } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { getStudentRepository } from '../../services/studentRepositoryService';
import { formatManuscriptDate, manuscriptStatusTone } from '../../utils/studentManuscript';
import { repositoryStatusLabel } from '../../utils/adminRepository';

export default function AdviserRepository() {
  const {token}=useAuth();
  const [params,setParams]=useSearchParams();
  const query=useMemo(()=>({search:params.get('q') ?? '',department:params.get('department') ?? '',program:params.get('program') ?? '',year:params.get('year') ?? '',domain:'',access:'',page:Math.max(1,Math.floor(Number(params.get('page')) || 1)),pageSize:[5,7,10,25,50].includes(Number(params.get('pageSize'))) ? Number(params.get('pageSize')) : 7}),[params]);
  const load=useCallback((signal:AbortSignal)=>getStudentRepository(token,query,signal),[token,query]);
  const {data,error,isLoading,refresh}=useStudentResource(load);
  function update(key:string,value:string|number) {const next=new URLSearchParams(params);if(value)next.set(key,String(value));else next.delete(key);if(key!=='page')next.delete('page');setParams(next,{replace:true});}
  const filtered=Boolean(query.search || query.department || query.program || query.year);
  return <HeadPage title="Research Repository" description="Browse approved and archived institutional research across departments.">
    <StudentSection title="Research List" className="admin-compact-list">
      <form className="head-controls" role="search" onSubmit={e=>e.preventDefault()}>
        <AdminSearch id="adviser-repository-search" label="Search research" placeholder="Title, author or keyword" value={query.search} onChange={v=>update('q',v)} />
        {(['department','program','year'] as const).map(key=><AdminSelect key={key} id={'adviser-repository-'+key} label={key==='year' ? 'Research year' : key==='program' ? 'Program' : 'Department'} allLabel={key==='year' ? 'All years' : key==='program' ? 'All programs' : 'All departments'} value={query[key]} onChange={v=>update(key,v)} options={(data?.filters[key] ?? []).map(value=>({value,label:value}))} />)}
        {filtered && <Button variant="quiet" onClick={()=>setParams(query.pageSize===7 ? {} : {pageSize:String(query.pageSize)})}>Clear filters</Button>}
      </form>
      {isLoading ? <LoadingState label="Loading research repository" /> : error ? <><ErrorState title="Could not load research" description={error} /><Button onClick={refresh}>Try again</Button></> : data && <>
        <AdminTable caption="Institutional research repository" rows={data.items} empty={filtered ? 'No research matches your search or filters.' : 'No approved or archived research is available yet.'} columns={[
          {key:'title',header:'Research Title',className:'admin-cell-title',render:r=><div><Link to={'/adviser/repository/'+r.id}>{r.title}</Link><span className="admin-subtext">{r.authors?.join(', ') || '—'} · {r.year || '—'}</span></div>},
          {key:'unit',header:'Academic Unit',render:r=><div>{r.department || '—'}<span className="admin-subtext">{r.program || '—'}</span></div>},
          {key:'status',header:'Status',render:r=><span className={'status-badge status-'+manuscriptStatusTone(r.manuscript_status)}>{repositoryStatusLabel(r.manuscript_status)}</span>},
          {key:'date',header:'Date Added',render:r=>formatManuscriptDate(r.approved_at || r.archived_at)},
          {key:'actions',header:'Actions',className:'admin-cell-actions',render:r=><Link className="button button-quiet button-sm head-table-icon-action" title="View research" aria-label={'View research: '+r.title} to={'/adviser/repository/'+r.id}><Eye size={17} aria-hidden="true" /></Link>},
        ]} />
        <AdminListPagination id="adviser-repository" noun="research records" pagination={data.pagination} onPage={v=>update('page',v)} onPageSize={v=>update('pageSize',v)} />
      </>}
    </StudentSection>
  </HeadPage>;
}
