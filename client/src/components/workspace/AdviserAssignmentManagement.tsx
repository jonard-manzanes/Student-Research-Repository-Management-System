import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Modal } from '../ui';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { generateAdviserCode, getAdviserAssignments, reviewAdviserRequest, revokeAdviserCode } from '../../services/adviserAssignmentService';
import { showNotification } from '../../services/notificationService';
import { formatManuscriptDate } from '../../utils/studentManuscript';
import type { AdviserAssignmentOverview, AdviserJoinCode } from '../../types/adviserAssignment';
import '../student/adviser-assignment.css';

export function AdviserAssignmentManagement() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAdviserAssignments(token, signal), [token]);
  const resource = useStudentResource(load, true);
  const refresh = resource.refresh;
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 30000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  const [open, setOpen] = useState(false);
  const [expiresOn, setExpiresOn] = useState('');
  const [busy, setBusy] = useState(false);
  const guard = useRef(false);
  const [override, setOverride] = useState<{ version: AdviserAssignmentOverview | null; code: AdviserJoinCode | null } | null>(null);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const pendingCount = resource.data?.pendingRequests.length ?? 0;
  const code = override?.version === resource.data ? override.code : resource.data?.code;
  function close() {
    if (busy) return;
    setOpen(false);
  }
  async function mutate(action: () => Promise<unknown>, message: string) {
    if (guard.current) return;
    guard.current = true; setBusy(true);
    try { await action(); showNotification('success', message); resource.refresh(); }
    catch (error) { showNotification('error', error instanceof Error ? error.message : 'Unable to update adviser assignments.'); }
    finally { guard.current = false; setBusy(false); }
  }
  return <>
    <div className="assignment-actions assignment-management-actions">
      <Button type="button" variant="secondary" aria-haspopup="dialog" onClick={() => setOpen(true)}>Join Code</Button>
      <Button type="button" variant="secondary" aria-haspopup="dialog" onClick={() => setRequestsOpen(true)}>
        Pending Requests{pendingCount > 0 && ` (${pendingCount})`}
      </Button>
    </div>
    <Modal title="Pending Requests" open={requestsOpen} onClose={() => { if (!busy) setRequestsOpen(false); }}>
      <div className="assignment-panel">
      {resource.error ? <><p className="submit-field-error" role="alert">{resource.error}</p><Button onClick={resource.refresh}>Try again</Button></>
        : !resource.data ? <p className="submit-field-hint">Loading join requests…</p>
          : !resource.data.pendingRequests.length ? <p className="submit-field-hint">No pending requests.</p>
            : resource.data.pendingRequests.map(request => <div className="assignment-request" key={request.id}>
              <div><strong>{request.student_name}</strong><p className="submit-field-hint">{request.program_name || 'Program not assigned'} · {formatManuscriptDate(request.created_at)}</p></div>
              <div className="assignment-actions">
                <Button type="button" size="sm" disabled={busy} onClick={() => void mutate(() => reviewAdviserRequest(token, request.id, 'approve'), 'Student assignment approved.')}>Approve</Button>
                <Button type="button" variant="quiet" size="sm" disabled={busy} onClick={() => void mutate(() => reviewAdviserRequest(token, request.id, 'reject'), 'Join request rejected.')}>Reject</Button>
              </div>
            </div>)}
      </div>
    </Modal>
    <Modal title="Adviser Join Code" open={open} onClose={close}>
      <div id="adviser-code-content">
      {resource.error ? <p className="submit-field-error">{resource.error}</p> : !resource.data ? <p>Loading your code…</p> : <>
        {code ? <><div className="assignment-code-row"><strong className="assignment-code">{code.code}</strong>
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => {
            void (async () => {
              try { await navigator.clipboard.writeText(code.code); showNotification('success', 'Join code copied.'); }
              catch { showNotification('error', 'Copy is unavailable. Select and copy the displayed code.'); }
            })();
          }}>Copy Code</Button></div><p className="submit-field-hint">{code.expires_at ? `Expires ${formatManuscriptDate(code.expires_at)} (Philippine time)` : 'No expiration date.'}</p></> : <p className="submit-field-hint">No active join code.</p>}
        <details className="assignment-code-settings">
          <summary>Manage join code</summary>
          <div className="assignment-code-settings-row">
        <div className="submit-field"><label htmlFor="code-expiry">Expiration date (optional)</label><input id="code-expiry" type="date" value={expiresOn} disabled={busy} onChange={event => setExpiresOn(event.target.value)} /></div>
        <div className="assignment-actions">
          <Button type="button" size="sm" disabled={busy} onClick={() => void mutate(async () => {
            const version = resource.data;
            const generated = await generateAdviserCode(token, expiresOn, Boolean(code));
            setOverride({ version, code: generated });
          }, code ? 'Join code regenerated. The previous code is invalid.' : 'Join code generated.')}>{busy ? 'Updating…' : code ? 'Regenerate Code' : 'Generate Code'}</Button>
          {code && <Button type="button" variant="quiet" size="sm" disabled={busy} onClick={() => void mutate(async () => {
            const version = resource.data; await revokeAdviserCode(token); setOverride({ version, code: null });
          }, 'Join code revoked.')}>Revoke Code</Button>}
        </div>
          </div>
          <p className="submit-field-hint">Regenerating or revoking prevents new requests using the old code; existing requests remain pending.</p>
        </details>
      </>}
      </div>
    </Modal>
  </>;
}
