import { useCallback, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { getAdminAnalytics } from '../../services/adminAnalyticsService';
import { AdminPage } from '../../components/admin/AdminUI';
import { Button, ErrorState, Modal } from '../../components/ui';
import { StudentSection } from '../../components/student/StudentUI';
import { HeadSummary } from '../../components/workspace/HeadUI';
import { AnalyticsFilters } from '../../components/admin/AnalyticsFilters';
import { analyticsDateError } from '../../utils/adminAnalytics';
import { AnalyticsChart } from '../../components/admin/AnalyticsChart';
import { DepartmentPerformanceTable } from '../../components/admin/DepartmentPerformanceTable';
import { AdminReportModal } from '../../components/admin/AdminReportModal';
import { emptyAnalyticsFilters, manuscriptStatusLabels } from '../../types/adminAnalytics';
import type { AnalyticsOptions, AnalyticsRow } from '../../types/adminAnalytics';
import './analytics-reports.css';

export default function AnalyticsReports() {
  const {token} = useAuth();
  const [filters,setFilters] = useState({...emptyAnalyticsFilters}),[options,setOptions] = useState<AnalyticsOptions>();
  const [details,setDetails] = useState<AnalyticsRow|null>(null),[reportOpen,setReportOpen] = useState(false),[trend,setTrend] = useState<'monthly'|'yearly'>('monthly');
  const load = useCallback(async(signal:AbortSignal)=>{
    if(analyticsDateError(filters))throw new Error(analyticsDateError(filters));
    const result=await getAdminAnalytics(token,filters,signal);
    if(!signal.aborted)setOptions(result.options);
    return result;
  },[token,filters]);
  const {data,isLoading,error,refresh} = useStudentResource(load);
  function selectDepartment(row:AnalyticsRow) {setDetails(row);}
  return <AdminPage title="Analytics & Reports" description="Monitor institution-wide research performance and generate reports."
    action={<Button variant="primary" disabled={!options} onClick={()=>setReportOpen(true)}>Generate Report</Button>}>
    <div className="admin-analytics-layout">
    <StudentSection title="Research overview" description="Filter institution-wide research statistics and department performance." className="analytics-overview-section">
      <AnalyticsFilters prefix="analytics" value={filters} options={options} onChange={v=>{setDetails(null);setFilters(v);}} reset compact/>
    </StudentSection>
    {isLoading && <div className="analytics-loading" role="status" aria-label="Loading analytics"><p>Loading institution-wide research statistics…</p><div className="analytics-skeleton-grid" aria-hidden="true">{Array.from({length:4},(_,i)=><div key={i}/>)}</div></div>}
    {!isLoading && error && <><ErrorState title="Could not load analytics" description={error}/><Button onClick={refresh}>Try again</Button></>}
    {!isLoading && !error && data && <>
      <div className="admin-analytics-summary"><HeadSummary items={[
        {label:'Total submitted manuscripts',value:data.summary.submitted},
        {label:'Approved manuscripts',value:data.summary.approved},{label:'Pending manuscripts',value:data.summary.pending},{label:'Returned manuscripts',value:data.summary.returned},
      ]}/></div>
      <dl className="analytics-institution-totals" aria-label="Institutional statistics">
        {([
          ['Total departments',data.summary.departments],['Total programs',data.summary.programs],
          ['Total registered students',data.summary.students],['Total research advisers',data.summary.advisers],
          ['Total department heads',data.summary.heads],
        ] as const).map(([label,count])=><div key={label}><dt>{label}</dt><dd>{count.toLocaleString()}</dd></div>)}
      </dl>
      {!data.summary.submitted && <p role="status" className="state-panel">No manuscripts match these filters. Departments and programs with no submissions remain visible below.</p>}
      <div className="admin-analytics-charts analytics-activity-grid" role="group" aria-label="Research activity">
        <StudentSection title="Submission trends" action={<div className="submit-field head-field"><label htmlFor="submission-trend-period">Time interval</label><select id="submission-trend-period" value={trend} onChange={e=>setTrend(e.target.value as 'monthly'|'yearly')}><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></div>}>
          <AnalyticsChart title={trend==='monthly'?'Monthly submissions':'Yearly submissions'} rows={data.charts[trend]} trend/>
        </StudentSection>
        <StudentSection title="Manuscript status distribution" description="Current status of the manuscripts in this selection."><AnalyticsChart title="Status distribution" rows={data.charts.statuses.map(r=>({...r,label:manuscriptStatusLabels[r.label]||r.label}))}/></StudentSection>
      </div>
      <StudentSection title="Department performance" className="analytics-departments-section admin-compact-list" description="Compare departments or open a program breakdown. All figures use the filters above."><DepartmentPerformanceTable rows={data.departments} onDetails={selectDepartment}/></StudentSection>
      <div className="admin-analytics-charts analytics-comparison-grid" role="group" aria-label="Department and program comparisons">
        <StudentSection title="Manuscript submissions by department" description="Select a department to view its programs.">
          <AnalyticsChart title="Department submissions" rows={data.departments.map(d=>({label:d.name,count:d.submitted}))} onSelect={i=>selectDepartment(data.departments[i])}/>
        </StudentSection>
        <StudentSection title="Department approval rates" description="Approved and archived manuscripts as a share of submissions."><AnalyticsChart title="Department approval rates" percent rows={data.departments.map(d=>({label:d.name,count:d.approvalRate}))} onSelect={i=>selectDepartment(data.departments[i])}/></StudentSection>
        <StudentSection title="Research output by program" description="Submission counts across the selected academic programs."><AnalyticsChart title="Program output" rows={data.programs.map(p=>({label:p.name+' · '+(data.options.departments.find(d=>Number(d.id)===p.departmentId)?.name||'Not recorded'),count:p.submitted}))}/></StudentSection>
      </div>
      <details className="analytics-scope-notes"><summary>Data definitions and scope</summary><ul>{data.notes.map(note=><li key={note}>{note}</li>)}</ul>
        <p>Manuscripts without a department: {data.unassigned.manuscripts}. Without a program: {data.unassigned.programs}. These remain included in institution-wide totals.</p>
        <p>Snapshot generated {new Date(data.generatedAt).toLocaleString('en-PH')}.</p>
      </details>
      {details && <Modal open closeIcon title={details.name+' — Department details'} onClose={()=>setDetails(null)} className="admin-modal admin-analytics-detail">
        <HeadSummary items={[{label:'Submitted',value:details.submitted},{label:'Approved',value:details.approved},{label:'Pending',value:details.pending},{label:'Returned',value:details.returned},{label:'Approval rate',value:details.approvalRate.toFixed(1)+'%'}]}/>
        <div className="analytics-table-scroll"><table className="analytics-performance-table"><caption>Program research statistics</caption><thead><tr>{['Program','Registered students','Submitted','Approved','Pending','Returned','Approval rate'].map(c=><th scope="col" key={c}>{c}</th>)}</tr></thead>
          <tbody>{data.programs.filter(p=>p.departmentId===details.id).map(p=><tr key={p.id}><th scope="row">{p.name}</th><td>{p.students}</td><td>{p.submitted}</td><td>{p.approved}</td><td>{p.pending}</td><td>{p.returned}</td><td>{p.approvalRate.toFixed(1)}%</td></tr>)}
            {!data.programs.some(p=>p.departmentId===details.id)&&<tr><td colSpan={7}>No programs match the current filters.</td></tr>}</tbody></table></div>
      </Modal>}
    </>}
    {reportOpen && options && <AdminReportModal token={token} initialFilters={filters} options={options} onClose={()=>setReportOpen(false)}/>}
    </div>
  </AdminPage>;
}
