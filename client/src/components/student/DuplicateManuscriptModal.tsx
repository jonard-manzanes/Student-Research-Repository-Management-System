import { Link } from 'react-router';
import { Button, Modal } from '../ui';
import type { DuplicateSubmissionFeedback } from '../../types/manuscript';

export function DuplicateManuscriptModal({ duplicate, busy, onClose, onConfirm }: {
  duplicate: DuplicateSubmissionFeedback | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return <Modal closeIcon className="admin-modal" title={duplicate?.title || 'Duplicate manuscript'} open={Boolean(duplicate)} onClose={() => !busy && onClose()}
    footer={<>
      <Button type="button" disabled={busy} onClick={onClose}>Close</Button>
      {duplicate?.code === 'POSSIBLE_DUPLICATE_MANUSCRIPT' && <Button type="button" variant="primary" disabled={busy} onClick={onConfirm}>{busy ? 'Submitting...' : 'Confirm and submit'}</Button>}
    </>}>
    <p>{duplicate?.message}</p>
    {duplicate?.accessMessage && <p>{duplicate.accessMessage}</p>}
    {duplicate?.existingManuscriptId && <Link to={'/student/manuscripts/' + duplicate.existingManuscriptId}>View existing manuscript</Link>}
  </Modal>;
}
