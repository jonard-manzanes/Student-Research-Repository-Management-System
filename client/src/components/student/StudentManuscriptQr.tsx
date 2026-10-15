import { useCallback, useState } from 'react';
import { QrCode } from 'lucide-react';
import { Button, ErrorState, LoadingState, Modal } from '../ui';
import { useStudentResource } from '../../hooks/useStudentResource';
import { getStudentManuscriptQr } from '../../services/manuscriptService';
import type { StudentVerificationQr } from '../../types/verification';
import './student-manuscript-qr.css';

export function StudentQrPreview({ record }: { record: StudentVerificationQr }) {
  return <div className="student-qr-preview">
    <img width={256} height={256} src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(record.qr_svg)} alt={`Verification QR code for approved version ${record.version_number}`} />
    <p>Approved version {record.version_number}</p>
    <p className="student-qr-identifier">{record.verification_id}</p>
    <a href={record.verification_url} target="_blank" rel="noopener noreferrer">Open public verification</a>
  </div>;
}

function StudentQrDialog({ token, manuscriptId, onClose }: { token: string | null; manuscriptId: number; onClose: () => void }) {
  const load = useCallback((signal: AbortSignal) => getStudentManuscriptQr(token, manuscriptId, signal), [token, manuscriptId]);
  const { data, isLoading, error, refresh } = useStudentResource(load);
  return <Modal title="Manuscript verification QR code" open onClose={onClose} className="student-qr-modal">
    {isLoading ? <LoadingState label="Loading verification QR code" /> : error ? <>
      <ErrorState title="QR code unavailable" description={error} /><Button type="button" onClick={refresh}>Try again</Button>
    </> : data && <StudentQrPreview record={data} />}
  </Modal>;
}

export function StudentManuscriptQr({ token, manuscriptId, currentVersion }: { token: string | null; manuscriptId: number; currentVersion: number }) {
  const [open, setOpen] = useState(false);
  const load = useCallback((signal: AbortSignal) => getStudentManuscriptQr(token, manuscriptId, signal), [token, manuscriptId]);
  const { data, isLoading, error } = useStudentResource(load);
  if (isLoading || error || !data || data.version_number !== currentVersion || !data.verification_id?.trim() || !data.qr_svg?.trim() || !data.verification_url?.trim()) return null;
  return <>
    <div className="student-qr-verification-row">
      <div className="student-qr-verification-label">
        <QrCode size={17} strokeWidth={1.75} aria-hidden="true" />
        <div><span className="student-qr-verification-title">QR Verification</span><p>Approved version {data.version_number} · Ready to verify</p></div>
      </div>
      <Button type="button" size="sm" variant="secondary" className="student-qr-view-button" onClick={() => setOpen(true)} aria-label="View QR code for this approved manuscript">
        <QrCode size={15} strokeWidth={1.75} aria-hidden="true" />View QR
      </Button>
    </div>
    {open && <StudentQrDialog token={token} manuscriptId={manuscriptId} onClose={() => setOpen(false)} />}
  </>;
}
