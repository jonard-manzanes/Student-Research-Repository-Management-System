import { useCallback, useState } from 'react';
import { Modal, Button, ErrorState, LoadingState } from '../ui';
import { AdminBadge, AdminDetailList } from './AdminUI';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { downloadHistoricalFile, getAdminRepositoryDetail } from '../../services/historicalImportService';
import type { RepositoryAdminRecord } from '../../types/historicalImport';
import { formatAdminDateTime } from '../../utils/adminStats';
import { repositoryAddedDate, repositoryDisplayStatus, repositoryStatusTone, repositoryQr, repositoryStatusLabel, repositoryYear } from '../../utils/adminRepository';
import './repository-record-modal.css';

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
  const status = record ? repositoryDisplayStatus(record) : '';
  const date = (value: string | null) => value ? formatAdminDateTime(value) : '—';
  return <Modal open closeIcon title="Manuscript details" className="admin-modal manuscript-detail-modal" onClose={()=>{if(!busy)onClose();}}
    footer={historical && record ? <Button disabled={busy} onClick={()=>onEdit(record)}>Correct historical metadata</Button> : undefined}>
    {resource.isLoading ? <LoadingState label="Loading manuscript details" /> : resource.error ? <><ErrorState title="Could not load details" description={resource.error}/><Button onClick={resource.refresh}>Try again</Button></> : record && <div className="manuscript-detail-body">
      <section className="manuscript-detail-overview" aria-label="Manuscript overview">
        <div className="manuscript-detail-badges"><span className={'status-badge status-'+repositoryStatusTone(status)}>{repositoryStatusLabel(status)}</span><span className="manuscript-detail-source">{historical ? 'Historical import' : 'Student submission'}</span></div>
        <h3 className="manuscript-detail-title">{record.title}</h3>
        <p className="manuscript-detail-authors">{record.authors.join(', ') || '—'}</p>
        <AdminDetailList items={[
          {label:'Academic unit',value:<>{record.department || '—'}<span className="manuscript-detail-program">{record.program || '—'}</span></>,wide:true},
          {label:'Research year',value:repositoryYear(record).replace('Not recorded','—')},
          {label:'Date added',value:date(repositoryAddedDate(record))},
          {label:historical ? 'Original adviser' : 'Adviser',value:record.adviser_name || '—'},
          ...(historical ? [{label:'Original department head',value:record.head_name || '—'}] : []),
          {label:'QR verification',value:<AdminBadge status={repositoryQr(record)}/>},
        ]}/>
      </section>
      <section className="manuscript-detail-section" aria-labelledby="manuscript-abstract-heading"><h3 id="manuscript-abstract-heading">Abstract</h3><p className="manuscript-detail-abstract">{record.abstract || '—'}</p></section>
      <section className="manuscript-detail-section" aria-labelledby="manuscript-keywords-heading"><h3 id="manuscript-keywords-heading">Keywords</h3>{record.keywords.length ? <ul className="admin-keywords">{record.keywords.map((keyword,index)=><li key={index}>{keyword}</li>)}</ul> : <p>—</p>}</section>
      {historical && <section className="manuscript-detail-section" aria-labelledby="manuscript-files-heading"><h3 id="manuscript-files-heading">Files and QR code</h3>
        <div className="manuscript-detail-files">
          {record.file_name && <div><span>{record.file_name}</span><Button disabled={busy} size="sm" onClick={()=>download('original')}>Download original PDF</Button></div>}
          {record.evidence_file_name && <div><span>{record.evidence_file_name}</span><Button disabled={busy} size="sm" onClick={()=>download('evidence')}>Download evidence</Button></div>}
          {repositoryQr(record)==='Valid' && <div><span>Verification QR code</span><Button disabled={busy} size="sm" onClick={()=>download('qr')}>Download QR</Button></div>}
          {!record.file_name && !record.evidence_file_name && repositoryQr(record)!=='Valid' && <p>No files available.</p>}
        </div>
      </section>}
      {historical && <details className="manuscript-detail-disclosure"><summary>Historical provenance</summary>
        <AdminDetailList items={[
          {label:'Publication permission',value:record.publication_authorized ? 'Recorded' : 'Not recorded'},
          {label:'Imported by',value:record.imported_by ? 'Administrator #'+record.imported_by : '—'},
          {label:'Imported on',value:date(record.imported_at)},
          {label:'Source information',value:record.source_information || '—',wide:true},
          {label:'Prior approval evidence',value:record.approval_evidence || '—',wide:true},
        ]}/>
      </details>}
      <details className="manuscript-detail-disclosure"><summary>Version history <span>({record.versions.length})</span></summary>
        {record.versions.length ? <ol className="manuscript-detail-timeline">{record.versions.map(version=><li key={version.version_number}><div><strong>Version {version.version_number}</strong><span>{date(version.created_at)}</span></div><p>{version.change_summary || 'No change summary recorded.'}</p></li>)}</ol> : <p>No versions recorded.</p>}
      </details>
      <details className="manuscript-detail-disclosure"><summary>Approval history <span>({record.reviews.length})</span></summary>
        {record.reviews.length ? <ol className="manuscript-detail-timeline">{record.reviews.map(review=><li key={review.id}><div><strong>{review.reviewer_role==='department_head' ? 'Department Head' : review.reviewer_role==='adviser' ? 'Adviser' : repositoryStatusLabel(review.reviewer_role)}</strong><span>{date(review.reviewed_at)}</span></div><p>{review.reviewer_name || '—'} · {repositoryStatusLabel(review.decision)} · Version {review.version_number}</p>{review.remarks && <p>{review.remarks}</p>}</li>)}</ol> : <p>No reviews recorded.</p>}
      </details>
    </div>}
    {busy && <p className="manuscript-detail-download-status" role="status">Preparing download…</p>}
    {error && <p role="alert" className="admin-form-error">{error}</p>}
  </Modal>;
}
