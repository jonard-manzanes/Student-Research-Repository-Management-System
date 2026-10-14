import { useRef, useState, type FormEvent } from 'react';
import { Button, Modal } from '../ui';
import { useAuth } from '../../hooks/useAuth';
import { createHistoricalDraft, correctHistoricalMetadata, uploadHistoricalPdf } from '../../services/historicalImportService';
import type { HistoricalMetadata, RepositoryAdminData, RepositoryAdminRecord } from '../../types/historicalImport';
import './historical-import.css';

export function ImportManuscriptModal({ data, record, onSaved, onClose }: {
  data: RepositoryAdminData; record?: RepositoryAdminRecord; onSaved: () => void; onClose: () => void;
}) {
  const { token } = useAuth();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<HistoricalMetadata>(() => ({
    title: record?.title || '', abstract: record?.abstract || '', keywords: record?.keywords || [], authors: record?.authors || [''],
    adviserName: record?.adviser_name || '', headName: record?.head_name || '', researchYear: record?.research_year || new Date().getFullYear() - 1,
    departmentId: record?.department_id || 0, programId: record?.program_id || 0,
    sourceInformation: record?.source_information || '', approvalEvidence: record?.approval_evidence || '',
    publicationAuthorized: Boolean(record?.publication_authorized), accessLevel: record?.access_level || 'institutional',
  }));
  const [pdf, setPdf] = useState<File | null>(null), [evidence, setEvidence] = useState<File | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const saved = useRef<RepositoryAdminRecord | null>(record ?? null);
  const metadataSaved = useRef(false);
  const originalUploaded = useRef(Boolean(record?.file_name));
  const evidenceUploaded = useRef(Boolean(record?.evidence_file_name));
  const authorKeys = useRef(form.authors.map((_, index) => index));
  const nextAuthorKey = useRef(form.authors.length);
  function set<K extends keyof HistoricalMetadata>(key: K, value: HistoricalMetadata[K]) { setForm(current => ({ ...current, [key]: value })); }
  function validate(target: number) {
    if (!form.title.trim() || !form.abstract.trim() || !form.keywords.some(word => word.trim()) || !form.departmentId || !form.programId || !Number.isInteger(form.researchYear) || form.researchYear < 1900 || form.researchYear > new Date().getFullYear()) return 'Complete the research information.';
    if (target > 1 && (!form.authors.length || form.authors.some(name => !name.trim()) || !form.adviserName.trim())) return 'Enter each author and the original adviser.';
    if (target > 2 && (!form.sourceInformation.trim() || (record && !reason.trim()))) return 'Enter provenance information and a correction reason when editing.';
    return '';
  }
  function file(selected: File | undefined, update: (file: File | null) => void) {
    if (selected && (selected.type !== 'application/pdf' || !selected.name.toLowerCase().endsWith('.pdf') || selected.size > 50 * 1024 * 1024)) { setError('Choose a PDF of at most 50 MB.'); update(null); return; }
    setError(''); update(selected || null);
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); const message = validate(step); if (message) return setError(message);
    if (step < 3) { setStep(step + 1); setError(''); return; }
    setBusy(true); setError('');
    try {
      const input = { ...form, authors: form.authors.map(name => name.trim()), keywords: form.keywords.map(word => word.trim()).filter(Boolean) };
      if (!saved.current) saved.current = await createHistoricalDraft(token, input);
      else if (record && !metadataSaved.current) saved.current = await correctHistoricalMetadata(token, record.id, input, reason, record.metadata_revision);
      metadataSaved.current = true;
      if (pdf && !originalUploaded.current) { await uploadHistoricalPdf(token, saved.current.id, pdf, 'original'); originalUploaded.current = true; }
      if (evidence && !evidenceUploaded.current) { await uploadHistoricalPdf(token, saved.current.id, evidence, 'evidence'); evidenceUploaded.current = true; }
      onSaved(); onClose();
    } catch (caught) { setError((caught instanceof Error ? caught.message : 'Import failed.') + (saved.current ? ' The draft is saved; retry the upload or close and reopen it.' : '')); }
    finally { setBusy(false); }
  }
  const field = (key: 'title' | 'abstract' | 'adviserName' | 'headName' | 'sourceInformation' | 'approvalEvidence', label: string, multiline = false, optional = false) => <div className="submit-field submit-field-full"><label htmlFor={'historical-' + key}>{label}{optional ? ' (optional)' : ''}</label>{multiline ? <textarea id={'historical-' + key} rows={3} maxLength={10000} value={form[key]} onChange={e => set(key, e.target.value)} /> : <input id={'historical-' + key} maxLength={key === 'title' ? 500 : 200} value={form[key]} onChange={e => set(key, e.target.value)} />}</div>;
  return <Modal open title={record ? 'Correct historical metadata' : 'Import Research'} onClose={() => { if (!busy) onClose(); }} className="admin-modal admin-modal-wide"
    footer={<><Button disabled={busy} onClick={onClose}>Close</Button>{step > 1 && <Button disabled={busy || metadataSaved.current} onClick={() => setStep(step - 1)}>Back</Button>}<Button disabled={busy} variant="primary" type="submit" form="historical-import-form">{busy ? 'Saving…' : step < 3 ? 'Next' : record ? 'Save correction' : 'Save pending import'}</Button></>}>
    <ol className="historical-steps" aria-label="Import steps">{['Research information', 'Original contributors', 'Document and verification'].map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined}>{index + 1}. {label}</li>)}</ol>
    <form id="historical-import-form" className="admin-form-grid historical-form" onSubmit={submit}>
      <fieldset disabled={busy || metadataSaved.current} className="historical-fields">
      {step === 1 && <>{field('title', 'Research title')}{field('abstract', 'Abstract', true)}
        <div className="submit-field submit-field-full"><label htmlFor="historical-keywords">Keywords</label><input id="historical-keywords" value={form.keywords.join(',')} onChange={e => set('keywords', e.target.value.split(','))} placeholder="Separate with commas" /></div>
        <div className="submit-field"><label htmlFor="historical-year">Research year</label><input id="historical-year" type="number" min={1900} max={new Date().getFullYear()} value={form.researchYear} onChange={e => set('researchYear', Number(e.target.value))} /></div>
        <div className="submit-field"><label htmlFor="historical-department">Department</label><select id="historical-department" value={form.departmentId} onChange={e => { set('departmentId', Number(e.target.value)); set('programId', 0); }}><option value={0}>Select department</option>{data.departments.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></div>
        <div className="submit-field submit-field-full"><label htmlFor="historical-program">Program</label><select id="historical-program" value={form.programId} onChange={e => set('programId', Number(e.target.value))}><option value={0}>Select program</option>{data.programs.filter(item => item.department_id === form.departmentId).map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></div></>}
      {step === 2 && <><p className="submit-field-full">Enter original contributor names. Accounts are not required.</p>{form.authors.map((name, index) => <div className="submit-field submit-field-full" key={authorKeys.current[index]}><label htmlFor={'historical-author-' + index}>Author {index + 1}</label><div className="historical-author"><input id={'historical-author-' + index} maxLength={200} value={name} onChange={e => set('authors', form.authors.map((value, position) => position === index ? e.target.value : value))} /><Button disabled={form.authors.length === 1} onClick={() => { authorKeys.current.splice(index, 1); set('authors', form.authors.filter((_, position) => position !== index)); }}>Remove</Button></div></div>)}<Button disabled={form.authors.length >= 30} onClick={() => { authorKeys.current.push(nextAuthorKey.current++); set('authors', [...form.authors, '']); }}>Add author</Button>{field('adviserName', 'Original adviser')}{field('headName', 'Original department head', false, true)}</>}
      {step === 3 && <>{field('sourceInformation', 'Source / provenance', true)}{field('approvalEvidence', 'Prior approval evidence', true, true)}
        <div className="submit-field submit-field-full"><label htmlFor="historical-access">Publication access</label><select id="historical-access" value={form.accessLevel} onChange={e => set('accessLevel', e.target.value as HistoricalMetadata['accessLevel'])}><option value="institutional">Institutional access</option><option value="public_metadata">Public metadata; PDF restricted to institution</option></select></div>
        <label className="historical-check submit-field-full"><input type="checkbox" checked={form.publicationAuthorized} onChange={e => set('publicationAuthorized', e.target.checked)} />Publication permission is documented for the selected access.</label>
        {record && <div className="submit-field submit-field-full"><label htmlFor="historical-reason">Correction reason</label><input id="historical-reason" maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} /></div>}
      </>}
      </fieldset>
      {step === 3 && <>
        {!originalUploaded.current && <div className="submit-field submit-field-full"><label htmlFor="historical-pdf">Original manuscript PDF (optional for draft)</label><input disabled={busy} id="historical-pdf" type="file" accept="application/pdf,.pdf" onChange={e => file(e.target.files?.[0], setPdf)} /></div>}
        {!evidenceUploaded.current && <div className="submit-field submit-field-full"><label htmlFor="historical-evidence">Approval / permission evidence PDF (optional)</label><input disabled={busy} id="historical-evidence" type="file" accept="application/pdf,.pdf" onChange={e => file(e.target.files?.[0], setEvidence)} /></div>}
        <div className="historical-review submit-field-full"><strong>{form.title}</strong><p>{form.authors.join(', ')} · {form.researchYear}</p><p>Adviser: {form.adviserName}</p><p>{data.departments.find(item => item.id === form.departmentId)?.name} · {data.programs.find(item => item.id === form.programId)?.name}</p><p>Original PDF: {pdf?.name || record?.file_name || 'Not uploaded'}</p><p>Evidence: {evidence?.name || record?.evidence_file_name || form.approvalEvidence || 'Not supplied'}</p><p>Permission: {form.publicationAuthorized ? 'Confirmed' : 'Pending'} · {form.accessLevel === 'institutional' ? 'Institutional access' : 'Public metadata'}</p><p>Imports remain pending until an administrator verifies provenance and permission. Corrections require reverification.</p></div>
      </>}
      {error && <p role="alert" className="admin-form-error submit-field-full">{error}</p>}
    </form>
  </Modal>;
}
