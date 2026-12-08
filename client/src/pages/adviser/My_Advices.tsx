import { useCallback, useState } from 'react';
import { HeadPage } from '../../components/workspace/HeadUI';
import { StudentSection } from '../../components/student/StudentUI';
import { AdminSearch, AdminSelect, AdminTable } from '../../components/admin/AdminUI';
import { AdminListPagination } from '../../components/admin/AdminListControls';
import { Button, ErrorState, LoadingState } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { usePagination } from '../../hooks/usePagination';
import { getAdviserAdvisees } from '../../services/adviserReviewService';
import { filterAssignedStudents, groupAssignedStudents } from '../../utils/adviserAdvisees';
import { AdviserAssignmentManagement } from '../../components/workspace/AdviserAssignmentManagement';

export default function MyAdvisees() {
  const {token}=useAuth();
  const [search,setSearch]=useState(''),[program,setProgram]=useState(''),[size,setSize]=useState(7);
  const load=useCallback((signal:AbortSignal)=>getAdviserAdvisees(token,signal),[token]);
  const {data,error,isLoading,refresh}=useStudentResource(load);
  const assigned=filterAssignedStudents(groupAssignedStudents(data?.students ?? []),'');
  const rows=filterAssignedStudents(assigned,search).filter(s=>!program || s.program_name===program).sort((a,b)=>a.name.localeCompare(b.name));
  const {pagination,setPage,pageItems}=usePagination(rows,size);
  return <HeadPage title="My Advisees" description="View the students currently assigned to you." action={<AdviserAssignmentManagement />}>
    <StudentSection title="Student List">
      <form className="head-controls" role="search" onSubmit={e=>e.preventDefault()}>
        <AdminSearch id="advisee-search" label="Search students" placeholder="Student name or program" value={search} onChange={v=>{setSearch(v);setPage(1);}} />
        <AdminSelect id="advisee-program" label="Program" allLabel="All programs" value={program} onChange={v=>{setProgram(v);setPage(1);}} options={[...new Set(assigned.map(s=>s.program_name).filter((v):v is string=>Boolean(v)))].sort().map(value=>({value,label:value}))} />
        {(search || program) && <Button variant="quiet" onClick={()=>{setSearch('');setProgram('');setPage(1);}}>Clear filters</Button>}
      </form>
      {isLoading ? <LoadingState label="Loading your assigned students" /> : error ? <><ErrorState title="Could not load advisees" description={error} /><Button onClick={refresh}>Try again</Button></> : data && <>
        <AdminTable caption="Currently assigned students" rows={pageItems.map(s=>({...s,id:String(s.id)}))} empty={search || program ? 'No matching students. Try another student name or program.' : 'No assigned students. Students appear here when they join using your code or your Department Head assigns them to you.'} columns={[
          {key:'name',header:'Student',className:'admin-cell-title',render:s=><strong>{s.name.trim() || 'Student name unavailable'}</strong>},
          {key:'unit',header:'Academic Unit',render:s=><div>{s.department_name || '—'}<span className="admin-subtext">{s.program_name || '—'}</span></div>},
          {key:'manuscripts',header:'Research Titles',render:s=><div className="adviser-student-research">{s.manuscripts.length ? s.manuscripts.map(m=><p key={m.id}>{m.title || 'Untitled manuscript'}</p>) : 'No manuscript yet'}</div>},
        ]} />
        <AdminListPagination id="adviser-students" noun="students" pagination={pagination} onPage={setPage} onPageSize={v=>{setSize(v);setPage(1);}} />
      </>}
    </StudentSection>
  </HeadPage>;
}
