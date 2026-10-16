import { useCallback, useState } from 'react';
import { Modal, Button, ErrorState, LoadingState } from '../ui';
import { AdminBadge, AdminDetailList } from './AdminUI';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { downloadHistoricalFile, getAdminRepositoryDetail, verifyHistoricalRecord } from '../../services/historicalImportService';
import type { RepositoryAdminRecord } from '../../types/historicalImport';
import { formatAdminDateTime } from '../../utils/adminStats';
import { repositoryPublication, repositoryQr, repositoryStatusLabel, repositoryYear } from '../../utils/adminRepository';

export function RepositoryRecordModal({ id, onClose, onEdit, onChanged }: {
  id: number; onClose: () => void; onEdit: (record: RepositoryAdminRecord) => void; onChanged: () => void;
}) {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAdminRepositoryDetail(token,id,signal),[token,id]);
  const resource = useStudentResource(load);
  const record = resource.data;
  const [confirmed,setConfirmed] = useState(false);
  const [notes,setNotes] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const historical = record?.source_type === 'historical_import';
  async function download(kind: 'original'|'evidence'|'qr') {
    setBusy(true);setError('');
    try { await downloadHistoricalFile(token,id,kind); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to download file.'); }
    finally { setBusy(false); }
  }
  async function verify() {
    if (!record || !confirmed || busy) return;
    setBusy(true);setError('');
    try { await verifyHistoricalRecord(token,id,record.metadata_revision,notes);onChanged();resource.refresh();setConfirmed(false); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Verification failed.'); }
    finally { setBusy(false); }
  }
  return <Modal open title="Manuscript details" className="admin-modal admin-modal-wide" onClose={()=>{if(!busy)onClose();}}
    footer={<><Button disabled={busy} onClick={onClose}>Close</Button>{historical && record && <Button disabled={busy} onClick={()=>onEdit(record)}>Correct historical metadata</Button>}</>}>
    {resource.isLoading ? <LoadingState label="Loading manuscript details" /> : resource.error ? <><ErrorState title="Could not load details" description={resource.error}/><Button onClick={resource.refresh}>Try again</Button></> : record && <>
      <h3 className="admin-detail-title">{record.title}</h3>
      <AdminDetailList items={[
        {label:'Authors',value:record.authors.join(', ') || 'Not recorded',wide:true},
        {label:'Adviser',value:record.adviser_name || 'Not recorded'},
        {label:'Academic year',value:repositoryYear(record)},
        {label:'Department',value:record.department || 'Not recorded'},
        {label:'Program',value:record.program || 'Not recorded'},
        {label:'Approval status',value:<AdminBadge status={repositoryStatusLabel(record.status)}/>},
        {label:'Repository record',value:<AdminBadge status={repositoryPublication(record)}/>},
        {label:'QR verification',value:<AdminBadge status={repositoryQr(record)}/>},
        {label:'Submitted',value:formatAdminDateTime(record.submitted_at)},
      ]}/>
      <section className="admin-detail-section"><h3>Abstract</h3><p>{record.abstract || 'Not recorded'}</p></section>
      <section className="admin-detail-section"><h3>Keywords</h3><p>{record.keywords.join(', ') || 'Not recorded'}</p></section>
      <section className="admin-detail-section"><h3>Version history</h3>
        {record.versions.length ? <ul className="admin-timeline">{record.versions.map(version=><li key={version.version_number}><strong>Version {version.version_number} — {version.change_summary || 'No change summary recorded'}</strong><span>{formatAdminDateTime(version.created_at)}</span></li>)}</ul> : <p>No versions recorded.</p>}
      </section>
      <section className="admin-detail-section"><h3>Approval information</h3>
        {record.reviews.length ? <ul className="admin-timeline">{record.reviews.map(review=><li key={review.id}><strong>{repositoryStatusLabel(review.reviewer_role)}: {repositoryStatusLabel(review.decision)} — {review.reviewer_name || 'Not recorded'}</strong><p>Version {review.version_number}{review.remarks ? ' · '+review.remarks : ''}</p><span>{formatAdminDateTime(review.reviewed_at)}</span></li>)}</ul> : <p>No review decisions recorded in this system.</p>}
      </section>
      {historical && <section className="admin-detail-section"><h3>Historical provenance</h3>
        <p>{record.source_information || 'Not recorded'}</p><p>{record.approval_evidence || 'No prior approval evidence recorded'}</p>
        <p>Original department head: {record.head_name || 'Not recorded'}</p>
        <p>Verification: {record.verification_status || 'Pending'} · {formatAdminDateTime(record.verified_at)}</p>
        <p>Publication permission: {record.publication_authorized ? 'Recorded' : 'Pending'}</p>
        <div className="admin-cell-actions">
          {record.file_name && <Button disabled={busy} onClick={()=>download('original')}>Download original PDF</Button>}
          {record.evidence_file_name && <Button disabled={busy} onClick={()=>download('evidence')}>Download evidence</Button>}
          {repositoryQr(record)==='Valid' && <Button disabled={busy} onClick={()=>download('qr')}>Download QR</Button>}
        </div>
        {record.verification_status !== 'verified' && <div className="admin-form-grid">
          <div className="submit-field submit-field-full"><label htmlFor="repository-verification-notes">Verification notes</label><textarea id="repository-verification-notes" value={notes} maxLength={2000} onChange={event=>setNotes(event.target.value)} disabled={busy}/></div>
          <label className="submit-field-full"><input type="checkbox" checked={confirmed} disabled={busy} onChange={event=>setConfirmed(event.target.checked)}/> I have checked the provenance and documented publication permission.</label>
          <Button disabled={busy || !confirmed} onClick={verify}>Verify historical record</Button>
          <p className="head-note">Repository verification records provenance and permission; it does not grant academic approval.</p>
        </div>}
      </section>}
    </>}
    {error && <p role="alert" className="admin-form-error">{error}</p>}
  </Modal>;
}
