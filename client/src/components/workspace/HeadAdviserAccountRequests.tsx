import { useState } from 'react';
import { Button, Modal } from '../ui';
import { showNotification } from '../../services/notificationService';
import { formatManuscriptDate } from '../../utils/studentManuscript';
import '../student/adviser-assignment.css';

type AdviserAccountRequest = { id: number; name: string; email: string; department_id: number; department_name: string; created_at: string };

// Frontend only: sample requests until the adviser registration backend exists.
// One belongs to another department to show that heads only see their own.
function sampleRequests(department: { id: number; name: string }): AdviserAccountRequest[] {
  const today = new Date();
  const daysAgo = (days: number) => new Date(today.getTime() - days * 86400000).toISOString();
  return [
    { id: 1, name: 'Maria Santos', email: 'maria.santos@evsu.edu.ph', department_id: department.id, department_name: department.name, created_at: daysAgo(0) },
    { id: 2, name: 'Jose Reyes', email: 'jose.reyes@evsu.edu.ph', department_id: department.id, department_name: department.name, created_at: daysAgo(2) },
    { id: 3, name: 'Ana Lopez', email: 'ana.lopez@evsu.edu.ph', department_id: -1, department_name: 'Another Department', created_at: daysAgo(1) },
  ];
}

/** Header button that opens a compact modal of adviser accounts waiting for this head's approval. */
export function HeadAdviserAccountRequests({ department }: { department: { id: number; name: string } }) {
  const [requests, setRequests] = useState(() => sampleRequests(department));
  const [open, setOpen] = useState(false);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const pending = requests.filter(request => request.department_id === department.id);

  function close() { setOpen(false); setRejectingId(null); }
  function decide(request: AdviserAccountRequest, approved: boolean) {
    setRequests(current => current.filter(item => item.id !== request.id));
    setRejectingId(null);
    if (pending.length === 1) setOpen(false);
    showNotification('success', approved ? request.name + "'s adviser account was approved." : request.name + "'s adviser account request was rejected.");
  }

  if (!pending.length) return null;

  return <>
    <Button type="button" variant="primary" size="sm" onClick={() => setOpen(true)}>
      Pending adviser accounts <span className="head-adviser-request-count">{pending.length}</span>
    </Button>
    <Modal title="Pending adviser accounts" open={open} onClose={close} className="head-adviser-requests-modal"
      footer={<Button type="button" variant="quiet" onClick={close}>Close</Button>}>
      <p className="submit-field-hint">Advisers who registered under {department.name}. Approve them so they can sign in.</p>
      {pending.map(request => <div className="assignment-request head-adviser-request" key={request.id}>
        <div>
          <strong>{request.name}</strong>
          <p className="submit-field-hint">{request.email} · {formatManuscriptDate(request.created_at)}</p>
          {rejectingId === request.id && <input className="head-adviser-reject-reason" aria-label={'Reason for rejecting ' + request.name}
            placeholder="Reason (optional)" maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} autoFocus />}
        </div>
        {rejectingId === request.id ? <div className="head-adviser-request-actions">
          <Button type="button" variant="quiet" size="sm" onClick={() => setRejectingId(null)}>Back</Button>
          <Button type="button" variant="danger" size="sm" onClick={() => decide(request, false)}>Confirm reject</Button>
        </div> : <div className="head-adviser-request-actions">
          <Button type="button" variant="quiet" size="sm" onClick={() => { setReason(''); setRejectingId(request.id); }}>Reject</Button>
          <Button type="button" variant="primary" size="sm" onClick={() => decide(request, true)}>Approve</Button>
        </div>}
      </div>)}
    </Modal>
  </>;
}
