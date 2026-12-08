import { useCallback, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Eye } from 'lucide-react';
import { AdminSearch, AdminSelect, AdminTable, type AdminColumn } from '../../components/admin/AdminUI';
import { AdminListPagination } from '../../components/admin/AdminListControls';
import { StudentPage, StudentSection } from '../../components/student/StudentUI';
import { Button, ErrorState, LoadingState } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { getStudentRepository } from '../../services/studentRepositoryService';
import type { StudentRepositoryRecord } from '../../types/studentRepository';
import './research-repository.css';

export default function ResearchRepository({repositoryPath='/student/repository'}:{repositoryPath?:string}) {
 const [params,setParams]=useSearchParams();const navigate=useNavigate();const {token}=useAuth();
 const query=useMemo(()=>({search:params.get('q')??'',program:params.get('program')??'',department:params.get('department')??'',year:params.get('year')??'',domain:'',access:'',page:Math.max(1,Math.floor(Number(params.get('page'))||1)),pageSize:[5,7,10,25,50].includes(Number(params.get('pageSize')))?Number(params.get('pageSize')):7}),[params]);
 const load=useCallback((signal:AbortSignal)=>getStudentRepository(token,query,signal),[token,query]);const {data,isLoading,error,refresh}=useStudentResource(load);
 function update(key:string,value:string|number){const next=new URLSearchParams(params);if(value)next.set(key,String(value));else next.delete(key);next.delete('domain');next.delete('access');if(key!=='page')next.delete('page');setParams(next,{replace:true});}
 function clear(){const next=new URLSearchParams(params);for(const key of ['q','program','department','year','domain','access','page'])next.delete(key);setParams(next,{replace:true});}
 const filtered=Boolean(query.search||query.program||query.department||query.year);
 type Row=Omit<StudentRepositoryRecord,'id'> & {id:string};
 const columns:AdminColumn<Row>[]=[
  {key:'title',header:'Research Title',className:'admin-cell-title',render:row=><div><strong>{row.title}</strong><span className="admin-subtext">{row.authors?.join(', ') || '—'} · {row.year || '—'}</span></div>},
  {key:'unit',header:'Academic Unit',render:row=><div>{row.department || '—'}<span className="admin-subtext">{row.program || '—'}</span></div>},
  {key:'status',header:'Status',render:row=><span className={'status-badge status-'+(row.manuscript_status==='archived'?'neutral':'success')}>{row.manuscript_status==='archived'?'Archived':'Approved'}</span>},
  {key:'adviser',header:'Adviser',render:row=>row.adviser || '—'},
  {key:'actions',header:'Actions',className:'admin-cell-actions',render:row=><Link className="button button-quiet button-sm student-icon-action" to={repositoryPath+'/'+row.id} title="View research" aria-label={'View research: '+row.title}><Eye size={17} aria-hidden="true"/></Link>},
 ];
 return <StudentPage title="Research Repository" description="Browse approved and archived research across departments. PDFs require institutional sign-in.">
  <StudentSection title="Research List" className="student-repository-list">
   <form className="head-controls" role="search" onSubmit={e=>e.preventDefault()}>
    <AdminSearch id="student-repository-search" label="Search research" placeholder="Title, keyword or author" value={query.search} onChange={value=>update('q',value)}/>
    <AdminSelect id="student-repository-department" label="Department" allLabel="All departments" value={query.department} onChange={value=>update('department',value)} options={(data?.filters.department??[]).map(value=>({value,label:value}))}/>
    <AdminSelect id="student-repository-year" label="Research year" allLabel="All years" value={query.year} onChange={value=>update('year',value)} options={(data?.filters.year??[]).map(value=>({value,label:value}))}/>
    <details className="student-more-filters"><summary>More Filters</summary><div className="head-controls"><AdminSelect id="student-repository-program" label="Program" allLabel="All programs" value={query.program} onChange={value=>update('program',value)} options={(data?.filters.program??[]).map(value=>({value,label:value}))}/></div></details>
    {filtered && <Button variant="quiet" onClick={clear}>Clear filters</Button>}
   </form>
   {isLoading?<LoadingState label="Loading research repository"/>:error?<><ErrorState description={error}/><Button onClick={refresh}>Try again</Button></>:data && <>
    <AdminTable caption="Institutional research repository" columns={columns} rows={data.items.map(row=>({...row,id:String(row.id)}))} onRowClick={row=>navigate(repositoryPath+'/'+row.id)} empty={filtered?'No research matches your search or filters.':'No approved or archived research is available yet.'}/>
    <AdminListPagination id="student-repository" noun="research records" pagination={data.pagination} onPage={page=>update('page',page)} onPageSize={size=>update('pageSize',size)}/>
   </>}
  </StudentSection>
 </StudentPage>;
}
