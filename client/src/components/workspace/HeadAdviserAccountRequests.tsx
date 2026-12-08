import { useCallback, useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { Button, Modal } from '../ui';
import { showNotification } from '../../services/notificationService';
import { formatManuscriptDate } from '../../utils/studentManuscript';
import '../student/adviser-assignment.css';

import type { AdviserAccountRequest } from '../../types/headWorkspace';
import { useAuth } from '../../hooks/useAuth';
import { getAdviserAccountRequests, decideAdviserAccount } from '../../services/headWorkspaceService';

/** Header button that opens a compact modal of adviser accounts waiting for this head's approval. */
export function HeadAdviserAccountRequests({ department, onChanged }: { department: { id: number; name: string }; onChanged?: () => void }) {
  const { token } = useAuth();
  const [requests, setRequests] = useState<AdviserAccountRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async (signal?: AbortSignal) => {
    try { const items = await getAdviserAccountRequests(token, signal); if (!signal?.aborted) { setRequests(items); setError(''); } }
    catch (failure) { if (!signal?.aborted) setError(failure instanceof Error ? failure.message : 'Unable to load requests.'); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [token]);
  useEffect(() => {
    const controller = new AbortController();
    getAdviserAccountRequests(token, controller.signal)
      .then(items => { if (!controller.signal.aborted) { setRequests(items); setError(''); } })
      .catch((failure: unknown) => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Unable to load requests.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token, department.id]);
  const [open, setOpen] = useState(false);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const pending = requests;

  function close() { setOpen(false); setRejectingId(null); }
  async function decide(request: AdviserAccountRequest, approved: boolean) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const result = await decideAdviserAccount(token, request.id, approved, approved ? undefined : reason);
      setRejectingId(null);
      await load(); onChanged?.();
      showNotification(result.emailDelivered ? 'success' : 'error', result.emailDelivered ? request.name + (approved ? "'s adviser account was approved." : "'s adviser account request was rejected.") : 'Decision saved, but the email could not be delivered.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to update request.'); }
    finally { setBusy(false); }
  }

  return <>
    <Button disabled={busy} type="button" variant="primary" size="sm" onClick={() => setOpen(true)}>
      <UserCheck size={16} aria-hidden="true" />Pending adviser accounts <span className="head-adviser-request-count">{pending.length}</span>
    </Button>
    <Modal closeIcon title="Pending adviser accounts" open={open} onClose={close} className="admin-modal admin-modal-wide head-adviser-requests-modal">
      <p className="submit-field-hint">Advisers who registered under {department.name}. Approve them so they can sign in.</p>
      {loading && <p role="status">Loading requests...</p>}
      {error && <p role="alert">{error} <button type="button" disabled={busy} onClick={() => void load()}>Retry</button></p>}
      {!loading && !error && !pending.length && <p>No pending adviser accounts.</p>}
      {pending.map(request => <div className="assignment-request head-adviser-request" key={request.id}>
        <div>
          <strong>{request.name}</strong>
          <p className="submit-field-hint">{request.email} · {formatManuscriptDate(request.created_at)}</p>
          {rejectingId === request.id && <input className="head-adviser-reject-reason" aria-label={'Reason for rejecting ' + request.name}
            placeholder="Reason (optional)" maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} autoFocus />}
        </div>
        {rejectingId === request.id ? <div className="head-adviser-request-actions">
          <Button disabled={busy} type="button" variant="quiet" size="sm" onClick={() => setRejectingId(null)}>Back</Button>
          <Button disabled={busy} type="button" variant="danger" size="sm" onClick={() => decide(request, false)}>Confirm reject</Button>
        </div> : <div className="head-adviser-request-actions">
          <Button disabled={busy} type="button" variant="quiet" size="sm" onClick={() => { setReason(''); setRejectingId(request.id); }}>Reject</Button>
          <Button disabled={busy} type="button" variant="primary" size="sm" onClick={() => decide(request, true)}>Approve</Button>
        </div>}
      </div>)}
    </Modal>
  </>;
}
