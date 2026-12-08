import { Copy, KeyRound } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Modal } from '../ui';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { generateAdviserCode, getAdviserAssignments, revokeAdviserCode } from '../../services/adviserAssignmentService';
import { showNotification } from '../../services/notificationService';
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
  const [busy, setBusy] = useState(false);
  const guard = useRef(false);
  const [override, setOverride] = useState<{ version: AdviserAssignmentOverview | null; code: AdviserJoinCode | null } | null>(null);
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
      <Button type="button" variant="primary" aria-haspopup="dialog" onClick={() => setOpen(true)}><KeyRound size={16} aria-hidden="true" />Join Code</Button>

    </div>
    <Modal closeIcon className="admin-modal adviser-code-modal" title="Adviser Join Code" open={open} onClose={close}>
      <div id="adviser-code-content">
      {resource.error ? <p className="submit-field-error">{resource.error}</p> : !resource.data ? <p>Loading your code…</p> : <>
        {code ? <>
          <span className="adviser-code-label">Your join code</span><div className="adviser-code-inline"><strong className="assignment-code">{code.code}</strong>
          <div className="adviser-code-actions">
            <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => {
              void (async () => {
                try { await navigator.clipboard.writeText(code.code); showNotification('success', 'Join code copied.'); }
                catch { showNotification('error', 'Copy is unavailable. Select and copy the displayed code.'); }
              })();
            }}><Copy size={16} aria-hidden="true" />Copy Code</Button>
            <Button type="button" className="adviser-code-revoke" variant="quiet" size="sm" disabled={busy} onClick={() => void mutate(async () => {
              const version = resource.data; await revokeAdviserCode(token); setOverride({ version, code: null });
            }, 'Join code revoked.')}>{busy ? 'Revoking...' : 'Revoke Code'}</Button>
          </div></div>
        </> : <div className="adviser-code-display"><p>No active join code.</p>
          <Button type="button" variant="primary" disabled={busy} onClick={() => void mutate(async () => {
            const version = resource.data;
            const generated = await generateAdviserCode(token, '');
            setOverride({ version, code: generated });
          }, 'Join code generated.')}>{busy ? 'Generating...' : 'Generate Code'}</Button>
        </div>}
      </>}
      </div>
    </Modal>
  </>;
}
