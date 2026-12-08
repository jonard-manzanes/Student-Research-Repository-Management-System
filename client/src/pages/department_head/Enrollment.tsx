import { useEffect, useState } from 'react';
import { HeadPage, HeadSummary, HeadPaginationControls } from '../../components/workspace/HeadUI';
import { EnrollmentImportForm, EnrollmentStudentForm, EnrollmentBatchForm } from '../../components/workspace/EnrollmentForms';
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
    action={<div className="enrollment-actions"><Button onClick={() => {void downloadEnrollmentTemplate(token).catch(e => setError(e.message));}}>Download template</Button><Button onClick={() => open({type:'student'})} disabled={!data?.batches.length}>Add student</Button><Button variant="primary" onClick={() => open({type:'import'})}>Import enrollment list</Button></div>}>
    {error && <p role="alert">{error} <Button onClick={() => setVersion(v => v+1)}>Retry</Button></p>}{notice && <p role="status">{notice}</p>}
    {data && <>
      {!data.enforced && <Card className="student-section"><h2>Prepare enrollment lists before enabling access checks</h2><p>Enrollment checks are in preparation mode. Review pending accounts and import your official lists. Enabling checks will restrict all students in this department without valid enrollment, including existing sessions.</p><Button disabled={!data.batches.length} onClick={() => open({type:'enforce'})}>Review and enable enrollment checks</Button></Card>}
      <HeadSummary items={[{label:'Total Enrolled Students',value:s?.total},{label:'Registered Students',value:s?.registered},{label:'Unregistered Students',value:s?.unregistered},{label:'Pending Verification',value:s?.pending},{label:'Expired or Restricted Students',value:s?.restricted}]} />
      <Card className="student-section"><h2>Student enrollment</h2><div className="head-controls enrollment-filters">
        <label className="head-field head-search-field">Search name or email<input type="search" value={query.search || ''} onChange={e => filter('search',e.target.value)} /></label>
        <label className="head-field">Enrollment status<select value={query.status || ''} onChange={e => filter('status',e.target.value)}><option value="">All statuses</option>{Object.entries(statusLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="head-field">Registration<select value={query.registration || ''} onChange={e => filter('registration',e.target.value)}><option value="">All registrations</option><option>Registered</option><option>Not Registered</option></select></label>
        <label className="head-field">Batch<select value={query.batch_id || ''} onChange={e => filter('batch_id',e.target.value)}><option value="">All batches</option>{data.batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        {(['academic_year','semester'] as const).map(key => <label className="head-field" key={key}>{key === 'semester' ? 'Semester' : 'Academic year'}<select value={query[key] || ''} onChange={e => filter(key,e.target.value)}><option value="">All</option>{[...new Set(data.batches.map(b => b[key]))].map(v => <option key={v}>{v}</option>)}</select></label>)}
        <label className="head-field">Records per page<select value={query.pageSize} onChange={e => filter('pageSize',e.target.value)}>{[5,10,20].map(n => <option key={n}>{n}</option>)}</select></label>
      </div><p className="head-note">Enrollment and account activation are separate. Significant name or department mismatches require review. Dates use UTC; expiration includes the entire selected day.</p>
      {loading ? <p role="status">Loading students…</p> : <><div className="head-table-scroll"><table className="head-manuscript-table"><thead><tr>{['Full Name','Institutional Email Address','Registration Status','Enrollment Status','Valid Until','Actions'].map(l => <th key={l}>{l}</th>)}</tr></thead><tbody>{data.items.map(r => <tr key={r.id ? 'record-'+r.id : 'user-'+r.user_id}>
        <td>{r.first_name} {r.middle_name} {r.last_name}</td><td>{r.email}<small className="enrollment-detail">Email: {r.email_status}{r.account_status && ' · Account: '+r.account_status}</small></td><td>{r.registration_status}</td><td>{statusLabels[r.eligibility_status === 'revoked' ? 'revoked' : r.status]}{r.review && <strong className="enrollment-detail">Name or department mismatch — review required</strong>}{r.eligibility_status && <small className="enrollment-detail">Account eligibility: {statusLabels[r.eligibility_status]}</small>}</td><td>{r.expiration_date || '—'}<small className="enrollment-detail">{r.batch_name}</small></td>
        <td><div className="enrollment-actions"><Button size="sm" onClick={() => open({type:'student',record:r})}>{r.id ? 'Edit / extend' : 'Add enrollment'}</Button>{r.id && <Button size="sm" onClick={() => {void save('/records/'+r.id,{revoked:!r.revoked},'PATCH');}} disabled={busy}>{r.revoked ? 'Restore record' : 'Revoke record'}</Button>}{r.user_id && <Button size="sm" onClick={() => open({type:'restriction',record:r,restricted:!r.student_restricted})}>{r.student_restricted ? 'Restore student access' : 'Restrict all enrollment'}</Button>}</div></td>
      </tr>)}</tbody></table></div>{!data.items.length && <p>No enrollment records match these filters.</p>}<p className="head-result-count">{data.pagination.total} records</p><HeadPaginationControls pagination={data.pagination} onPage={page => {setLoading(true);setQuery(q => ({...q,page:String(page)}));}} /></>}
      </Card>
      <Card className="student-section"><h2>Enrollment batches</h2><div className="head-table-scroll"><table className="head-manuscript-table"><thead><tr>{['Batch','Academic year / semester','Validity','Uploaded','Students','Status','Actions'].map(l => <th key={l}>{l}</th>)}</tr></thead><tbody>{data.batches.map(b => <tr key={b.id}><td>{b.name}</td><td>{b.academic_year} / {b.semester}</td><td>{b.start_date} – {b.expiration_date}</td><td>{new Date(b.uploaded_at).toLocaleDateString()}<small className="enrollment-detail">{b.uploaded_by_name}</small></td><td>{b.total_students}</td><td>{b.status}</td><td><Button size="sm" onClick={() => open({type:'batch',batch:b})}>Change validity</Button></td></tr>)}</tbody></table></div>{!data.batches.length && <p>No enrollment batches uploaded yet.</p>}</Card>
    </>}
    {!data && loading && <p role="status">Loading enrollment management…</p>}
    {actionError && !dialog && <p role="alert">{actionError}</p>}
    <Modal title={dialog?.type === 'import' ? 'Import official enrollment list' : dialog?.type === 'batch' ? 'Change batch validity' : dialog?.type === 'enforce' ? 'Enable enrollment checks' : dialog?.type === 'restriction' ? 'Student enrollment restriction' : 'Student enrollment'} open={!!dialog} onClose={() => {if (!busy) setDialog(null);}}>
      {actionError && <p role="alert" className="enrollment-error">{actionError}</p>}
      {dialog?.type === 'import' && <EnrollmentImportForm token={token} busy={busy} save={body => save('/batches',body)} />}
      {dialog?.type === 'student' && <EnrollmentStudentForm record={dialog.record} batches={data?.batches || []} busy={busy} save={body => save(dialog.record?.id ? '/records/'+dialog.record.id : '/records',body,dialog.record?.id ? 'PATCH' : 'POST')} />}
      {dialog?.type === 'batch' && <EnrollmentBatchForm batch={dialog.batch} busy={busy} save={body => save('/batches/'+dialog.batch.id,body,'PATCH')} />}
      {dialog?.type === 'enforce' && <><p>There are {s?.pending} registered students awaiting verification and {s?.restricted} expired or restricted students. Once enabled, students without valid enrollment lose access on their next request. This cannot be disabled from this page.</p><Button variant="primary" disabled={busy} onClick={() => {void save('/enforcement',{enabled:true});}}>Enable checks for my department</Button></>}
      {dialog?.type === 'restriction' && <><p>{dialog.restricted ? 'Restrict this student across all enrollment batches. Their account and research records will be preserved.' : 'Remove the student-level restriction. A valid matching enrollment record is still required.'}</p><p>{dialog.record.first_name} {dialog.record.last_name} · {dialog.record.email}</p><Button disabled={busy} onClick={() => {void save('/students/'+dialog.record.user_id+'/restriction',{restricted:dialog.restricted},'PATCH');}}>Confirm {dialog.restricted ? 'restriction' : 'restoration'}</Button></>}
    </Modal>
  </HeadPage>;
}
