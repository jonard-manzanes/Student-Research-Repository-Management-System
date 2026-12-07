import './admin-modal-layout.css';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Modal } from '../ui';
import { useAuth } from '../../hooks/useAuth';
import { createHistoricalDraft, correctHistoricalMetadata, uploadHistoricalPdf, completeHistoricalImport } from '../../services/historicalImportService';
import type { HistoricalMetadata, RepositoryAdminData, RepositoryAdminRecord } from '../../types/historicalImport';
import './historical-import.css';
import { extractHistoricalMetadata, suggestHistoricalKeywords } from '../../services/historicalImportService';
import { KeywordSuggestions } from '../student/KeywordSuggestions';
import { mergeResearchKeywords } from '../../utils/researchKeywords';

const NAME_EXAMPLE = 'Juan Dela Cruz';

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
    publicationAuthorized: true, accessLevel: 'public_metadata',
  }));
  const [pdf, setPdf] = useState<File | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionMessage, setExtractionMessage] = useState('');
  const [extractionFailed, setExtractionFailed] = useState(false);
  const [keywordNotice, setKeywordNotice] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const metadataEdited = useRef({ title: Boolean(record?.title), abstract: Boolean(record?.abstract) });
  const previousExtraction = useRef({ title: '', abstract: '' });
  useEffect(() => {
    if (!pdf || !token) return;
    const controller = new AbortController();
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      setIsExtracting(true); setExtractionMessage(''); setExtractionFailed(false);
      try {
        const result = await extractHistoricalMetadata(pdf, token, controller.signal);
        if (!active) return;
        const previous = previousExtraction.current;
        setForm(current => ({ ...current,
          title: result.title && (!current.title.trim() || (!metadataEdited.current.title && current.title === previous.title)) ? result.title : current.title,
          abstract: result.abstract && (!current.abstract.trim() || (!metadataEdited.current.abstract && current.abstract === previous.abstract)) ? result.abstract : current.abstract,
        }));
        previousExtraction.current = { title: result.title || '', abstract: result.abstract || '' };
        setExtractionMessage(result.warnings.join(' '));
      } catch (error) {
        if (active) {
          setExtractionFailed(true);
          setExtractionMessage((error instanceof Error ? error.message : 'PDF extraction is unavailable.') + ' Enter the fields manually or select the PDF again.');
        }
      } finally { if (active) setIsExtracting(false); }
    });
    return () => { active = false; controller.abort(); };
  }, [pdf, token]);
  const [reason, setReason] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const saved = useRef<RepositoryAdminRecord | null>(record ?? null);
  const [metadataSaved, setMetadataSaved] = useState(false);
  const [originalUploaded, setOriginalUploaded] = useState(Boolean(record?.file_name));
  const [authorKeys, setAuthorKeys] = useState(form.authors.map((_, index) => index));
  const nextAuthorKey = useRef(form.authors.length);
  function set<K extends keyof HistoricalMetadata>(key: K, value: HistoricalMetadata[K]) { if (key === 'title') metadataEdited.current.title = true; if (key === 'abstract') metadataEdited.current.abstract = true; setForm(current => ({ ...current, [key]: value })); }
  function validate(target: number) {
    if (!form.title.trim() || !form.abstract.trim() || !form.keywords.some(word => word.trim()) || !form.departmentId || !form.programId || !Number.isInteger(form.researchYear) || form.researchYear < 1900 || form.researchYear > new Date().getFullYear()) return 'Complete the research information.';
    if (target > 1 && (!form.authors.length || form.authors.some(name => !name.trim()) || !form.adviserName.trim())) return 'Enter each author and the original adviser.';
    if (target > 1 && !form.headName.trim()) return 'Enter the original department head.';
    if (target > 2 && !pdf && !originalUploaded) return 'Select the original manuscript PDF to complete the import.';
    if (target > 2 && record && !reason.trim()) return 'Enter a correction reason when editing.';
    return '';
  }
  function file(selected: File | undefined, update: (file: File | null) => void) {
    if (selected && (selected.type !== 'application/pdf' || !selected.name.toLowerCase().endsWith('.pdf') || selected.size > 50 * 1024 * 1024)) { setError('Choose a PDF of at most 50 MB.'); update(null); return; }
    setError(''); update(selected || null);
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy || isExtracting) return; const message = validate(step); if (message) return setError(message);
    if (step < 3) { setStep(step + 1); setError(''); return; }
    setBusy(true); setError('');
    try {
      const input = { ...form, authors: form.authors.map(name => name.trim()), keywords: form.keywords.map(word => word.trim()).filter(Boolean) };
      if (!saved.current) saved.current = await createHistoricalDraft(token, input);
      else if (record && !metadataSaved) saved.current = await correctHistoricalMetadata(token, record.id, input, reason, record.metadata_revision);
      setMetadataSaved(true);
      if (pdf && !originalUploaded) { await uploadHistoricalPdf(token, saved.current.id, pdf, 'original'); setOriginalUploaded(true); }
      await completeHistoricalImport(token, saved.current.id);
      onSaved(); onClose();
    } catch (caught) { setError((caught instanceof Error ? caught.message : 'Import failed.') + (saved.current ? ' The draft is saved; retry the upload or close and reopen it.' : '')); }
    finally { setBusy(false); }
  }
  const field = (key: 'title' | 'abstract' | 'adviserName' | 'headName', label: string, multiline = false) => <div className="submit-field submit-field-full"><label htmlFor={'historical-' + key}>{label}</label>{multiline ? <textarea id={'historical-' + key} rows={3} maxLength={10000} value={form[key]} onChange={e => set(key, e.target.value)} /> : <input id={'historical-' + key} required={key === 'headName'} maxLength={key === 'title' ? 500 : 200} placeholder={key === 'adviserName' || key === 'headName' ? NAME_EXAMPLE : undefined} value={form[key]} onChange={e => set(key, e.target.value)} />}</div>;
  return <Modal open closeIcon title={record ? 'Correct historical metadata' : 'Import Research'} onClose={() => { if (!busy) onClose(); }} className="admin-modal admin-modal-wide admin-import-modal"
    footer={<><Button disabled={busy} onClick={onClose}>Cancel</Button>{step > 1 && <Button disabled={busy || metadataSaved} onClick={() => setStep(step - 1)}>Back</Button>}<Button disabled={busy || isExtracting} variant="primary" type="submit" form="historical-import-form">{busy ? 'Saving…' : step < 3 ? 'Next' : record ? 'Save correction' : 'Import and archive'}</Button></>}>
    <ol className="historical-steps" aria-label="Import steps">{['Research information', 'Original contributors', 'Review and archive'].map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined}>{index + 1}. {label}</li>)}</ol>
    <form id="historical-import-form" className="admin-form-grid historical-form" onSubmit={submit}>
      <fieldset disabled={busy || metadataSaved} className="historical-fields">
      {step === 1 && <>
        {!originalUploaded && <div className="submit-field submit-field-full"><label htmlFor="historical-pdf">Original manuscript PDF</label><input id="historical-pdf" type="file" accept="application/pdf,.pdf" onChange={e => { file(e.target.files?.[0], setPdf); setKeywordNotice(null); }} /><span className="submit-field-hint">PDF only, up to 50 MB. Select a PDF to extract its title and original abstract, then suggest keywords.</span></div>}
        {pdf && (isExtracting || extractionMessage) && <p className={`${extractionFailed ? 'admin-form-error' : 'submit-field-hint'} submit-field-full`} role={extractionFailed ? 'alert' : 'status'} aria-live="polite" aria-busy={isExtracting}>{isExtracting ? 'Extracting research title and original abstract from PDF…' : extractionMessage}</p>}
        {field('title', 'Research title')}{field('abstract', 'Abstract', true)}
        <div className="submit-field submit-field-full"><KeywordSuggestions key={`${pdf?.name}:${pdf?.lastModified}:${pdf?.size}:${form.title}:${form.abstract}`} token={token} title={form.title} abstract={form.abstract} pdf={pdf ?? undefined} keywords={form.keywords} disabled={busy || metadataSaved || isExtracting} suggest={suggestHistoricalKeywords} inputId="historical-keywords" onNotice={setKeywordNotice} onApply={values => { setForm(current => ({ ...current, keywords: mergeResearchKeywords(current.keywords, values) })); setKeywordNotice({ kind: 'success', message: 'Keywords applied. You can edit them before saving.' }); }}>
          <input id="historical-keywords" value={form.keywords.join(',')} onChange={e => set('keywords', e.target.value.split(','))} placeholder="Separate with commas" />
        </KeywordSuggestions>{keywordNotice && <p role={keywordNotice.kind === 'error' ? 'alert' : 'status'} className={keywordNotice.kind === 'error' ? 'admin-form-error' : 'submit-field-hint'}>{keywordNotice.message}</p>}</div>
        <div className="submit-field"><label htmlFor="historical-year">Research year</label><input id="historical-year" type="number" min={1900} max={new Date().getFullYear()} value={form.researchYear} onChange={e => set('researchYear', Number(e.target.value))} /></div>
        <div className="submit-field"><label htmlFor="historical-department">Department</label><select id="historical-department" value={form.departmentId} onChange={e => { set('departmentId', Number(e.target.value)); set('programId', 0); }}><option value={0}>Select department</option>{data.departments.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></div>
        <div className="submit-field submit-field-full"><label htmlFor="historical-program">Program</label><select id="historical-program" value={form.programId} onChange={e => set('programId', Number(e.target.value))}><option value={0}>Select program</option>{data.programs.filter(item => item.department_id === form.departmentId).map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></div></>}
      {step === 2 && <><p className="submit-field-full submit-field-hint">Enter original names (e.g. {NAME_EXAMPLE}). Contributor accounts are not required.</p>{form.authors.map((name, index) => <div className="submit-field submit-field-full" key={authorKeys[index]}><label htmlFor={'historical-author-' + index}>Author {index + 1}</label><div className="historical-author"><input id={'historical-author-' + index} maxLength={200} placeholder={NAME_EXAMPLE} value={name} onChange={e => set('authors', form.authors.map((value, position) => position === index ? e.target.value : value))} /><Button disabled={form.authors.length === 1} onClick={() => { setAuthorKeys(current => current.filter((_, position) => position !== index)); set('authors', form.authors.filter((_, position) => position !== index)); }}>Remove</Button></div></div>)}<Button disabled={form.authors.length >= 30} onClick={() => { setAuthorKeys(current => [...current, nextAuthorKey.current++]); set('authors', [...form.authors, '']); }}>Add author</Button>{field('adviserName', 'Original adviser')}{field('headName', 'Original department head')}</>}
      {step === 3 && <>
<p className="submit-field-full submit-field-hint">Titles, abstracts and research details are public when publication permission is confirmed. Original PDFs require institutional sign-in, just like student manuscripts.</p>
        {record && <div className="submit-field submit-field-full"><label htmlFor="historical-reason">Correction reason</label><input id="historical-reason" maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} /></div>}
      </>}
      </fieldset>
      {step === 3 && <>
        <div className="historical-review submit-field-full"><strong>{form.title}</strong><dl>
          <div className="historical-review-wide"><dt>Authors</dt><dd>{form.authors.join(', ')}</dd></div>
          <div><dt>Research year</dt><dd>{form.researchYear}</dd></div>
          <div><dt>Original adviser</dt><dd>{form.adviserName}</dd></div>
          <div><dt>Original department head</dt><dd>{form.headName}</dd></div>
          <div><dt>Department</dt><dd>{data.departments.find(item=>item.id===form.departmentId)?.name}</dd></div>
          <div className="historical-review-wide"><dt>Program</dt><dd>{data.programs.find(item=>item.id===form.programId)?.name}</dd></div>
          <div className="historical-review-wide"><dt>Original PDF</dt><dd>{pdf?.name || record?.file_name || 'Not uploaded'}</dd></div>
          <div className="historical-review-wide"><dt>Keywords</dt><dd>{form.keywords.join(', ')}</dd></div>
        </dl><details><summary>Read abstract</summary><p>{form.abstract}</p></details>
        <p className="submit-field-hint">Importing archives the record and generates its QR code without entering the student review workflow.</p></div>
      </>}
      {error && <p role="alert" className="admin-form-error submit-field-full">{error}</p>}
    </form>
  </Modal>;
}
