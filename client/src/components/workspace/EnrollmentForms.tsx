import { useState, type FormEvent } from 'react';
import { Button } from '../ui';
import { previewEnrollment } from '../../services/enrollmentService';
import type { EnrollmentBatch, EnrollmentPreview, EnrollmentRecord } from '../../types/enrollment';

export function EnrollmentPeriod({ start, end, onStart, onEnd }: { start: string; end: string; onStart: (v:string) => void; onEnd:(v:string) => void }) {
  return <><label>Start date (UTC)<input type="date" required value={start} onChange={e => onStart(e.target.value)} /></label>
    <label>Expiration date (inclusive, UTC)<input type="date" required min={start} value={end} onChange={e => onEnd(e.target.value)} /></label></>;
}
export function EnrollmentImportForm({ token, busy, save }: { token:string | null; busy:boolean; save:(body:unknown) => Promise<void> }) {
  const [preview,setPreview] = useState<EnrollmentPreview | null>(null),[error,setError] = useState(''),[reading,setReading] = useState(false);
  const [months,setMonths] = useState('6'),[start,setStart] = useState(new Date().toISOString().slice(0,10)),[end,setEnd] = useState('');
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!preview || preview.errors.length) return;
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    await save({ ...fields,months,start_date:start,expiration_date:end,records:preview.records });
  }
  return <form className="enrollment-form" onSubmit={submit}>
    <p>Upload the official fourth-year list for your assigned department. The file must contain only the four template columns. Middle name is optional.</p>
    <label>Batch name<input name="name" required maxLength={150} /></label>
    <div className="enrollment-form-grid"><label>Academic year<input name="academic_year" required maxLength={20} placeholder="2026-2027" /></label><label>Semester<input name="semester" required maxLength={30} placeholder="First semester" /></label></div>
    <label>Validity period<select value={months} onChange={e => setMonths(e.target.value)}>{[3,4,5,6,8,12].map(m => <option key={m} value={m}>{m} months</option>)}<option value="custom">Custom date range</option></select></label>
    {months === 'custom' ? <EnrollmentPeriod start={start} end={end} onStart={setStart} onEnd={setEnd} /> : <label>Start date (UTC)<input type="date" required value={start} onChange={e => setStart(e.target.value)} /></label>}
    <label>Enrollment file (.xlsx or .csv, up to 2 MB)<input type="file" required accept=".xlsx,.csv" disabled={reading || busy} onChange={async e => {
      const file = e.target.files?.[0]; setPreview(null); setError(''); if (!file) return;
      if (file.size > 2*1024*1024) { setError('File must be at most 2 MB.'); return; }
      setReading(true); try { setPreview(await previewEnrollment(token,file)); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to preview file.'); } finally { setReading(false); }
    }} /></label>
    {reading && <p role="status">Reading enrollment file…</p>}{error && <p role="alert">{error}</p>}
    {preview && <><p role="status">{preview.total} students · {preview.errors.length} validation errors. Confirming imports every valid row only when all errors are resolved.</p>
      {preview.errors.length > 0 && <ul className="enrollment-preview">{preview.errors.map((e,i) => <li key={i}>Row {e.row}: {e.message}</li>)}</ul>}
      <div className="head-table-scroll enrollment-preview"><table className="head-manuscript-table"><thead><tr><th>Name</th><th>Email</th></tr></thead><tbody>{preview.records.map((r,i) => <tr key={i}><td>{r.first_name} {r.middle_name} {r.last_name}</td><td>{r.email}</td></tr>)}</tbody></table></div></>}
    <Button variant="primary" type="submit" disabled={busy || reading || !preview || preview.errors.length > 0}>{busy ? 'Importing…' : 'Confirm import'}</Button>
  </form>;
}
export function EnrollmentStudentForm({ record, batches, busy, save }: { record?:EnrollmentRecord; batches:EnrollmentBatch[]; busy:boolean; save:(body:unknown) => Promise<void> }) {
  const [start,setStart] = useState(record?.start_date || ''),[end,setEnd] = useState(record?.expiration_date || '');
  const [inherit,setInherit] = useState(false);
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault(); const fields = Object.fromEntries(new FormData(e.currentTarget));
    await save({ ...fields,...(record?.id ? inherit ? {start_date:null,expiration_date:null} : { ...(start !== record.start_date ? {start_date:start} : {}),...(end !== record.expiration_date ? {expiration_date:end} : {}) } : { batch_id:Number(fields.batch_id) }) });
  }
  return <form className="enrollment-form" onSubmit={submit}>
    {!record?.id && <label>Enrollment batch<select name="batch_id" required defaultValue=""><option value="" disabled>Select batch</option>{batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
    <label>First name<input name="first_name" required maxLength={100} defaultValue={record?.first_name} /></label>
    <label>Middle name (optional)<input name="middle_name" maxLength={100} defaultValue={record?.middle_name || ''} /></label>
    <label>Last name<input name="last_name" required maxLength={100} defaultValue={record?.last_name} /></label>
    <label>Institutional email address<input name="email" type="email" placeholder="juan.delacruz@evsu.edu.ph" required maxLength={254} defaultValue={record?.email} /></label>
    {record?.id && <><label><span><input type="checkbox" checked={inherit} onChange={e => setInherit(e.target.checked)} /> Use batch dates (remove individual exceptions)</span></label>{!inherit && <EnrollmentPeriod start={start} end={end} onStart={setStart} onEnd={setEnd} />}<p>Dates saved here are individual exceptions to batch validity.</p></>}
    <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : 'Save student'}</Button>
  </form>;
}
export function EnrollmentBatchForm({ batch,busy,save }: { batch:EnrollmentBatch;busy:boolean;save:(body:unknown) => Promise<void> }) {
  const [start,setStart] = useState(batch.start_date),[end,setEnd] = useState(batch.expiration_date);
  return <form className="enrollment-form" onSubmit={async e => {e.preventDefault(); await save({start_date:start,expiration_date:end});}}>
    <p>Changing batch dates affects records without individual date exceptions.</p><EnrollmentPeriod start={start} end={end} onStart={setStart} onEnd={setEnd} /><Button type="submit" variant="primary" disabled={busy}>Save validity period</Button>
  </form>;
}
