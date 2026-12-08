import { useEffect, useState } from 'react';
import { HeadPage, HeadSummary } from '../../components/workspace/HeadUI';
import { EnrollmentImportForm, EnrollmentStudentForm, EnrollmentBatchForm } from '../../components/workspace/EnrollmentForms';
import { AdminSearch, AdminSelect } from '../../components/admin/AdminUI';
import { AdminListPagination } from '../../components/admin/AdminListControls';
import { Download, UserPlus, Upload, Pencil, RotateCcw, Ban, ShieldCheck, ShieldBan, CalendarDays } from 'lucide-react';
import { Button, Card, Modal } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { getEnrollment, updateEnrollment, downloadEnrollmentTemplate } from '../../services/enrollmentService';
import type { EnrollmentBatch, EnrollmentData, EnrollmentRecord } from '../../types/enrollment';
import './enrollment.css';
const statusLabels = { pending:'Pending Verification',verified:'Verified',upcoming:'Upcoming',expired:'Expired',revoked:'Revoked' };
type Dialog = { type:'import' } | { type:'student'; record?:EnrollmentRecord } | { type:'batch'; batch:EnrollmentBatch } | { type:'enforce' } | { type:'restriction'; record:EnrollmentRecord; restricted:boolean } | null;
export default function Enrollment() {
  const { token } = useAuth();
  const [data,setData] = useState<EnrollmentData | null>(null),[error,setError] = useState(''),[notice,setNotice] = useState('');
  const [query,setQuery] = useState<Record<string,string>>({page:'1',pageSize:'10'}),[version,setVersion] = useState(0),[loading,setLoading] = useState(true);
  const [dialog,setDialog] = useState<Dialog>(null),[busy,setBusy] = useState(false),[actionError,setActionError] = useState('');
  useEffect(() => {
    const c = new AbortController();
    getEnrollment(token,query,c.signal).then(result => {if (!c.signal.aborted) {setData(result);setError('');}}).catch(e => {if (!c.signal.aborted) setError(e.message);}).finally(() => {if (!c.signal.aborted) setLoading(false);});
    return () => c.abort();
  },[token,query,version]);
  function filter(key:string,value:string) { setLoading(true);setQuery(q => ({...q,[key]:value,page:'1'})); }
  function open(next:Dialog) {setActionError('');setDialog(next);}
  async function save(path:string,body:unknown,method='POST') {
    if (busy) return;setBusy(true);setActionError('');
    try {const result = await updateEnrollment(token,path,body,method);setNotice(result.imported ? `Imported ${result.imported} students successfully.` : 'Enrollment updated successfully.');setDialog(null);setLoading(true);setVersion(v => v+1);}
    catch (e) {setActionError(e instanceof Error ? e.message : 'Unable to save enrollment.');}
    finally {setBusy(false);}
  }
  const s = data?.summary;
  return <HeadPage title="Enrollment Management" description="Official fourth-year student eligibility for your department."
    action={<div className="enrollment-actions"><Button onClick={() => {void downloadEnrollmentTemplate(token).catch(e => setError(e.message));}}><Download size={16} aria-hidden="true" />Download template</Button><Button onClick={() => open({type:'student'})} disabled={!data?.batches.length}><UserPlus size={16} aria-hidden="true" />Add student</Button><Button variant="primary" onClick={() => open({type:'import'})}><Upload size={16} aria-hidden="true" />Import enrollment list</Button></div>}>
    {error && <p role="alert">{error} <Button onClick={() => setVersion(v => v+1)}>Retry</Button></p>}{notice && <p role="status">{notice}</p>}
    {data && <>
      {!data.enforced && <Card className="student-section"><h2>Prepare enrollment lists before enabling access checks</h2><p>Enrollment checks are in preparation mode. Review pending accounts and import your official lists. Enabling checks will restrict all students in this department without valid enrollment, including existing sessions.</p><Button disabled={!data.batches.length} onClick={() => open({type:'enforce'})}>Review and enable enrollment checks</Button></Card>}
      <HeadSummary items={[{label:'Total Enrolled Students',value:s?.total},{label:'Registered Students',value:s?.registered},{label:'Unregistered Students',value:s?.unregistered},{label:'Pending Verification',value:s?.pending},{label:'Expired or Restricted Students',value:s?.restricted}]} />
      <Card className="student-section"><div className="student-section-heading"><h2>Student List</h2></div><form className="head-controls enrollment-filters" role="search" onSubmit={e=>e.preventDefault()}>
<AdminSearch id="enrollment-search" label="Search students" placeholder="Name or institutional email" value={query.search || ''} onChange={v=>filter('search',v)} />
<AdminSelect id="enrollment-status" label="Enrollment status" allLabel="All statuses" value={query.status || ''} onChange={v=>filter('status',v)} options={Object.entries(statusLabels).map(([value,label])=>({value,label}))} />
<AdminSelect id="enrollment-registration" label="Registration" allLabel="All registrations" value={query.registration || ''} onChange={v=>filter('registration',v)} options={['Registered','Not Registered'].map(value=>({value,label:value}))} />
<details className="head-more-filters"><summary>More Filters</summary><div className="head-controls">
<AdminSelect id="enrollment-batch" label="Batch" allLabel="All batches" value={query.batch_id || ''} onChange={v=>filter('batch_id',v)} options={data.batches.map(b=>({value:String(b.id),label:b.name}))} />
{(['academic_year','semester'] as const).map(key=><AdminSelect key={key} id={'enrollment-'+key} label={key === 'semester' ? 'Semester' : 'Academic year'} allLabel="All" value={query[key] || ''} onChange={v=>filter(key,v)} options={[...new Set(data.batches.map(b=>b[key]))].map(value=>({value,label:value}))} />)}
</div></details>
{Object.entries(query).some(([key,value])=>!['page','pageSize'].includes(key) && value) && <Button variant="quiet" onClick={()=>{setLoading(true);setQuery({page:'1',pageSize:query.pageSize});}}>Clear filters</Button>}
</form><p className="head-note">Enrollment and account activation are separate. Significant name or department mismatches require review. Dates use UTC; expiration includes the entire selected day.</p>
      {loading ? <p role="status">Loading students…</p> : <><div className="head-table-scroll"><table className="head-manuscript-table admin-table"><thead><tr>{['Full Name','Institutional Email Address','Registration Status','Enrollment Status','Valid Until','Actions'].map(l => <th key={l} scope="col" className={l === 'Actions' ? 'admin-cell-actions' : undefined}>{l}</th>)}</tr></thead><tbody>{data.items.map(r => <tr key={r.id ? 'record-'+r.id : 'user-'+r.user_id}>
        <td data-label="Full Name">{r.first_name} {r.middle_name} {r.last_name}</td><td data-label="Institutional Email Address">{r.email}<small className="enrollment-detail">Email: {r.email_status}{r.account_status && ' · Account: '+r.account_status}</small></td><td data-label="Registration Status">{r.registration_status}</td><td data-label="Enrollment Status"><span className={'status-badge status-'+(r.eligibility_status === 'revoked' || r.status === 'revoked' || r.status === 'expired' ? 'danger' : r.status === 'verified' ? 'success' : 'warning')}>{statusLabels[r.eligibility_status === 'revoked' ? 'revoked' : r.status]}</span>{r.review && <strong className="enrollment-detail">Name or department mismatch — review required</strong>}{r.eligibility_status && <small className="enrollment-detail">Account eligibility: {statusLabels[r.eligibility_status]}</small>}</td><td data-label="Valid Until">{r.expiration_date || '—'}<small className="enrollment-detail">{r.batch_name}</small></td>
        <td data-label="Actions" className="admin-cell-actions"><div className="enrollment-actions"><Button size="sm" className="head-table-icon-action" title={r.id ? 'Edit / extend' : 'Add enrollment'} aria-label={(r.id ? 'Edit enrollment: ' : 'Add enrollment: ')+r.email} onClick={() => open({type:'student',record:r})}>{r.id ? <Pencil size={17} aria-hidden="true" /> : <UserPlus size={17} aria-hidden="true" />}</Button>{r.id && <Button size="sm" className="head-table-icon-action" title={r.revoked ? 'Restore record' : 'Revoke record'} aria-label={(r.revoked ? 'Restore enrollment: ' : 'Revoke enrollment: ')+r.email} onClick={() => {void save('/records/'+r.id,{revoked:!r.revoked},'PATCH');}} disabled={busy}>{r.revoked ? <RotateCcw size={17} aria-hidden="true" /> : <Ban size={17} aria-hidden="true" />}</Button>}{r.user_id && <Button size="sm" className="head-table-icon-action" title={r.student_restricted ? 'Restore student access' : 'Restrict all enrollment'} aria-label={(r.student_restricted ? 'Restore student access: ' : 'Restrict all enrollment: ')+r.email} onClick={() => open({type:'restriction',record:r,restricted:!r.student_restricted})}>{r.student_restricted ? <ShieldCheck size={17} aria-hidden="true" /> : <ShieldBan size={17} aria-hidden="true" />}</Button>}</div></td>
      </tr>)}</tbody></table></div>{!data.items.length && <p>No enrollment records match these filters.</p>}<AdminListPagination id="enrollment" noun="students" pageSizes={[5,10,20]} onPageSize={size=>filter('pageSize',String(size))} pagination={data.pagination} onPage={page => {setLoading(true);setQuery(q => ({...q,page:String(page)}));}} /></>}
      </Card>
      <Card className="student-section"><h2>Enrollment batches</h2><div className="head-table-scroll"><table className="head-manuscript-table admin-table"><thead><tr>{['Batch','Academic year / semester','Validity','Uploaded','Students','Status','Actions'].map(l => <th key={l}>{l}</th>)}</tr></thead><tbody>{data.batches.map(b => <tr key={b.id}><td data-label="Batch">{b.name}</td><td data-label="Academic year / semester">{b.academic_year} / {b.semester}</td><td data-label="Validity">{b.start_date} – {b.expiration_date}</td><td data-label="Uploaded">{new Date(b.uploaded_at).toLocaleDateString()}<small className="enrollment-detail">{b.uploaded_by_name}</small></td><td data-label="Students">{b.total_students}</td><td data-label="Status"><span className={'status-badge status-'+(b.status === 'Active' ? 'success' : b.status === 'Expired' ? 'danger' : 'warning')}>{b.status}</span></td><td data-label="Actions" className="admin-cell-actions"><Button size="sm" className="head-table-icon-action" title="Change validity" aria-label={'Change batch validity: '+b.name} onClick={() => open({type:'batch',batch:b})}><CalendarDays size={17} aria-hidden="true" /></Button></td></tr>)}</tbody></table></div>{!data.batches.length && <p>No enrollment batches uploaded yet.</p>}</Card>
    </>}
    {!data && loading && <p role="status">Loading enrollment management…</p>}
    {actionError && !dialog && <p role="alert">{actionError}</p>}
    <Modal closeIcon className="admin-modal admin-modal-wide" title={dialog?.type === 'import' ? 'Import official enrollment list' : dialog?.type === 'batch' ? 'Change batch validity' : dialog?.type === 'enforce' ? 'Enable enrollment checks' : dialog?.type === 'restriction' ? 'Student enrollment restriction' : 'Student enrollment'} open={!!dialog} onClose={() => {if (!busy) setDialog(null);}}>
      {actionError && <p role="alert" className="enrollment-error">{actionError}</p>}
      {dialog?.type === 'import' && <EnrollmentImportForm token={token} busy={busy} save={body => save('/batches',body)} />}
      {dialog?.type === 'student' && <EnrollmentStudentForm record={dialog.record} batches={data?.batches || []} busy={busy} save={body => save(dialog.record?.id ? '/records/'+dialog.record.id : '/records',body,dialog.record?.id ? 'PATCH' : 'POST')} />}
      {dialog?.type === 'batch' && <EnrollmentBatchForm batch={dialog.batch} busy={busy} save={body => save('/batches/'+dialog.batch.id,body,'PATCH')} />}
      {dialog?.type === 'enforce' && <><p>There are {s?.pending} registered students awaiting verification and {s?.restricted} expired or restricted students. Once enabled, students without valid enrollment lose access on their next request. This cannot be disabled from this page.</p><Button variant="primary" disabled={busy} onClick={() => {void save('/enforcement',{enabled:true});}}>Enable checks for my department</Button></>}
      {dialog?.type === 'restriction' && <><p>{dialog.restricted ? 'Restrict this student across all enrollment batches. Their account and research records will be preserved.' : 'Remove the student-level restriction. A valid matching enrollment record is still required.'}</p><p>{dialog.record.first_name} {dialog.record.last_name} · {dialog.record.email}</p><Button disabled={busy} onClick={() => {void save('/students/'+dialog.record.user_id+'/restriction',{restricted:dialog.restricted},'PATCH');}}>Confirm {dialog.restricted ? 'restriction' : 'restoration'}</Button></>}
    </Modal>
  </HeadPage>;
}
