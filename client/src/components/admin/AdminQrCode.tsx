import './admin-modal-layout.css';
import { useCallback, useState } from 'react';
import { Button, Modal } from '../ui';
import { useStudentResource } from '../../hooks/useStudentResource';
import { getAdminRepositoryQr } from '../../services/historicalImportService';
import { getRepositoryVerification } from '../../services/historicalImportService';
import type { PublicVerification } from '../../types/verification';
import './admin-qr-code.css';

export function AdminVerificationDetails({ record, qrSvg, id }: { record: PublicVerification; qrSvg: string; id: number }) {
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qrSvg);
  return <div className="admin-verification-details">
    <h3>{record.title}</h3>
    <dl>
      {record.source_type === 'historical_import' ? <><dt>Research year</dt><dd>{record.research_year}</dd></> : <>
        <dt>Authors</dt><dd>{record.authors.join(', ')}</dd>
        <dt>Approval</dt><dd>Approved by Department Head</dd>
        <dt>Approval date</dt><dd>{new Date(record.approved_at).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Manila' })}</dd>
        <dt>Version</dt><dd>{record.version_number}</dd>
      </>}
    </dl>
    {record.source_type === 'historical_import' && <p className="admin-verification-note">Imported from the university&apos;s historical research collection.</p>}
    <div className="admin-verification-code">
      <img src={src} width={170} height={170} alt={`Verification QR code for ${record.title}`} />
      <a className="button button-primary button-sm" href={src} download={`manuscript-${id}-qr.svg`}>Download QR</a>
    </div>
  </div>;
}

export function AdminVerificationDialog({ token, id, identifier, onClose }: {
  token: string | null; id: number; identifier: string; onClose: () => void;
}) {
  const load = useCallback(async (signal: AbortSignal) => {
    const [qr, verification] = await Promise.all([
      getAdminRepositoryQr(token, id, signal), getRepositoryVerification(identifier, signal),
    ]);
    return { qr, verification };
  }, [token, id, identifier]);
  const { data, isLoading, error, refresh } = useStudentResource(load);
  const label = data?.verification.source_type === 'historical_import' ? 'Archived Historical Record' : data ? 'Approved Manuscript' : 'Manuscript Verification';
  return <Modal open closeIcon className="admin-verification-modal" title={<span className="admin-verification-badge">{label}</span>} onClose={onClose}>
    {isLoading ? <p role="status">Loading verification…</p> : error ? <div role="alert"><p>{error}</p><Button onClick={refresh}>Retry</Button></div> : data && <AdminVerificationDetails record={data.verification} qrSvg={data.qr.qr_svg} id={id} />}
  </Modal>;
}

export function AdminQrCode({ token, id, title, identifier }: {
  token: string | null; id: number; title: string; identifier: string;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <Button variant="quiet" size="sm" aria-label={`View verification for ${title}`} onClick={() => setOpen(true)}>View verification</Button>
    {open && <AdminVerificationDialog token={token} id={id} identifier={identifier} onClose={() => setOpen(false)} />}
  </>;
}
