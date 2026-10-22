import { useCallback, useState } from 'react';
import { Modal, Button, ErrorState, LoadingState } from '../ui';
import { AdminBadge, AdminDetailList } from './AdminUI';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { downloadHistoricalFile, getAdminRepositoryDetail } from '../../services/historicalImportService';
import type { RepositoryAdminRecord } from '../../types/historicalImport';
import { formatAdminDateTime } from '../../utils/adminStats';
import { repositoryAddedDate, repositoryDisplayStatus, repositoryPublication, repositoryQr, repositoryStatusLabel, repositoryYear } from '../../utils/adminRepository';

export function RepositoryRecordModal({ id, onClose, onEdit }: {
  id: number; onClose: () => void; onEdit: (record: RepositoryAdminRecord) => void;
}) {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAdminRepositoryDetail(token,id,signal),[token,id]);
  const resource = useStudentResource(load);
  const record = resource.data;
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const historical = record?.source_type === 'historical_import';
  async function download(kind: 'original'|'evidence'|'qr') {
    setBusy(true);setError('');
    try { await downloadHistoricalFile(token,id,kind); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to download file.'); }
    finally { setBusy(false); }
  }
  return <Modal open title="Manuscript details" className="admin-modal admin-modal-wide" onClose={()=>{if(!busy)onClose();}}
    footer={<><Button disabled={busy} onClick={onClose}>Close</Button>{historical && record && <Button disabled={busy} onClick={()=>onEdit(record)}>Correct historical metadata</Button>}</>}>
    {resource.isLoading ? <LoadingState label="Loading manuscript details" /> : resource.error ? <><ErrorState title="Could not load details" description={resource.error}/><Button onClick={resource.refresh}>Try again</Button></> : record && <>
      <h3 className="admin-detail-title">{record.title}</h3>
      <AdminDetailList items={[
        {label:'Authors',value:record.authors.join(', ') || 'Not recorded',wide:true},
        {label:'Adviser',value:record.adviser_name || 'Not recorded'},
        {label:'Research year',value:repositoryYear(record)},
        {label:'Department',value:record.department || 'Not recorded'},
        {label:'Program',value:record.program || 'Not recorded'},
        {label:'Status',value:<AdminBadge status={repositoryStatusLabel(repositoryDisplayStatus(record))}/>},
        {label:'Repository record',value:<AdminBadge status={repositoryPublication(record)}/>},
        {label:'QR verification',value:<AdminBadge status={repositoryQr(record)}/>},
        {label:historical || repositoryDisplayStatus(record) === 'archived' ? 'Added' : 'Submitted / added',value:formatAdminDateTime(repositoryAddedDate(record))},
      ]}/>
      <section className="admin-detail-section"><h3>Abstract</h3><p>{record.abstract || 'Not recorded'}</p></section>
      <section className="admin-detail-section"><h3>Keywords</h3><p>{record.keywords.join(', ') || 'Not recorded'}</p></section>
      <section className="admin-detail-section"><h3>Version history</h3>
        {record.versions.length ? <ul className="admin-timeline">{record.versions.map(version=><li key={version.version_number}><strong>Version {version.version_number} — {version.change_summary || 'No change summary recorded'}</strong><span>{formatAdminDateTime(version.created_at)}</span></li>)}</ul> : <p>No versions recorded.</p>}
      </section>
      {record.reviews.length > 0 && <section className="admin-detail-section"><h3>Approval information</h3>
        <ul className="admin-timeline">{record.reviews.map(review=><li key={review.id}><strong>{repositoryStatusLabel(review.reviewer_role)}: {repositoryStatusLabel(review.decision)} — {review.reviewer_name || 'Not recorded'}</strong><p>Version {review.version_number}{review.remarks ? ' · '+review.remarks : ''}</p><span>{formatAdminDateTime(review.reviewed_at)}</span></li>)}</ul>
      </section>}
      {historical && <section className="admin-detail-section"><h3>Historical provenance</h3>
        <AdminDetailList items={[
          {label:'Original department head',value:record.head_name || 'Not recorded'},
          {label:'Publication permission',value:<AdminBadge status={record.publication_authorized ? 'Verified' : 'Pending'} label={record.publication_authorized ? 'Recorded' : 'Pending'}/>},
          {label:'Imported by',value:'Administrator #'+record.imported_by},
          {label:'Imported on',value:formatAdminDateTime(record.imported_at)},
        ]}/>
        {(record.file_name || record.evidence_file_name || repositoryQr(record)==='Valid') && <div className="admin-detail-actions">
          {record.file_name && <Button disabled={busy} onClick={()=>download('original')}>Download original PDF</Button>}
          {record.evidence_file_name && <Button disabled={busy} onClick={()=>download('evidence')}>Download evidence</Button>}
          {repositoryQr(record)==='Valid' && <Button disabled={busy} onClick={()=>download('qr')}>Download QR</Button>}
        </div>}
      </section>}
    </>}
    {error && <p role="alert" className="admin-form-error">{error}</p>}
  </Modal>;
}
