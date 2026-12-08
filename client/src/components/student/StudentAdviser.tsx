import { UserPlus, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, Card, Modal } from '../ui';
import { useAuth } from '../../hooks/useAuth';
import { useAdviserAssignment } from '../../hooks/useAdviserAssignment';
import { requestAdviser } from '../../services/adviserAssignmentService';
import { showNotification } from '../../services/notificationService';
import { claimAssignmentToast, markAssignmentToastDisplayed } from '../../services/userNotificationService';
import type { StudentAdviserStatus } from '../../types/adviserAssignment';
import { formatManuscriptDate } from '../../utils/studentManuscript';
import './adviser-assignment.css';

export function AdviserJoinForm({ onJoined }: { onJoined?: (status: StudentAdviserStatus) => void }) {
  const { token } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const guard = useRef(false);
  async function join() {
    if (guard.current || submitted) return;
    if (!/^(?:[A-Z0-9]{6}|ADV-[A-F0-9]{16})$/.test(code.trim().toUpperCase())) { setError('Enter the complete join code provided by your adviser.'); return; }
    guard.current = true; setBusy(true); setError('');
    try {
      const status = await requestAdviser(token, code);
      setSubmitted(true);
      showNotification('success', 'You have joined your adviser.', undefined, 3000);
      onJoined?.(status);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : 'Unable to request an adviser.';
      setError(message); showNotification('error', message, undefined, 3000);
    } finally { guard.current = false; setBusy(false); }
  }
  return submitted ? <p className="submit-field-hint" role="status">You have joined your adviser.</p> : <div>
    <div className="assignment-join-form">
      <div className="submit-field"><label htmlFor="adviser-join-code">Adviser Join Code</label>
        <input id="adviser-join-code" value={code} maxLength={40} autoComplete="off" placeholder="A1B2C3" disabled={busy}
          aria-invalid={Boolean(error)} onChange={event => setCode(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter') { event.preventDefault(); void join(); }
          }} /></div>
      <Button type="button" disabled={busy || !token || !code.trim()} onClick={() => void join()}><UserPlus size={16} aria-hidden="true" />{busy ? 'Requesting…' : 'Join Adviser'}</Button>
    </div>
    {error && <p className="submit-field-error" role="alert">{error}</p>}
  </div>;
}
export function StudentAdviserDetails({ data, onJoined }: { data: StudentAdviserStatus; onJoined?: (status: StudentAdviserStatus) => void }) {
  if (data.status === 'assigned' && data.assignment) {
    const isActive = Boolean(data.assignment.adviser_active) && data.assignment.adviser_online === true;
    return <>
    <div className="student-adviser-heading">
      <p className="student-adviser-name"><strong>{data.assignment.adviser_name}</strong></p>
      <span className="status-badge status-approved">Assigned</span>
    </div>
    <p className="student-adviser-meta">
      <span className={'adviser-presence' + (isActive ? ' adviser-presence-active' : '')}>
        <span className="adviser-active-dot" aria-hidden="true" />{isActive ? 'Active' : 'Inactive'}
      </span>
      {data.assignment.department_name && <span>{data.assignment.department_name}</span>}
    </p>
    {!data.canSubmit && <p className="submit-field-error">This assignment is unavailable for submission. Contact your Department Head.</p>}
  </>;
  }
  if (data.status === 'pending' && data.request) return <>
    <p><strong>{data.request.adviser_name}</strong> <span className="status-badge status-in-review">Pending Approval</span></p>
    <p className="submit-field-hint">{data.request.department_name} · Requested {formatManuscriptDate(data.request.created_at)}</p>
    <p className="submit-field-hint">Enter your adviser code to complete the assignment immediately.</p><AdviserJoinForm onJoined={onJoined} />
  </>;
  return <>
    {data.status === 'rejected' && <p className="submit-field-hint">Your previous request was rejected. You may request another adviser.</p>}
    <AdviserJoinForm onJoined={onJoined} />
  </>;
}
export function StudentAdviserPanel({ compact = false }: { compact?: boolean }) {
  const resource = useAdviserAssignment();
  const content = <>
    {resource.error ? <><p className="submit-field-error" role="alert">{resource.error}</p><Button type="button" variant="quiet" onClick={resource.refresh}>Try again</Button></>
      : resource.data ? <StudentAdviserDetails data={resource.data} /> : <p className="submit-field-hint" role="status">Loading adviser assignment…</p>}
  </>;
  return compact ? content : <Card className="assignment-panel student-adviser-panel">{content}</Card>;
}
const adviserActionLabels: Record<StudentAdviserStatus['status'], { button: string; title: string }> = {
  assigned: { button: 'View Adviser', title: 'Adviser' },
  pending: { button: 'Join Adviser', title: 'Join Adviser' },
  rejected: { button: 'Join Adviser', title: 'Join Adviser' },
  unassigned: { button: 'Join Adviser', title: 'Join Adviser' },
};
// One claim per session token per page load, so re-renders and Strict Mode remounts cannot repeat it.
const assignmentToastClaims = new Map<string, Promise<void>>();
// Dashboard: the server records when each adviser assignment's toast was shown, so it appears
// once per assignment across logins, refreshes and devices instead of a permanent adviser card.
export function AdviserLoginNotice() {
  const { token } = useAuth();
  useEffect(() => {
    if (!token || assignmentToastClaims.has(token)) return;
    assignmentToastClaims.set(token, claimAssignmentToast(token).then(async claim => {
      if (!claim) return;
      showNotification('success', [claim.title, claim.department].filter(Boolean).join('\n'));
      await markAssignmentToastDisplayed(token, claim);
    }).catch(() => { /* The toast is optional; an unconfirmed claim expires and is offered again later. */ }));
  }, [token]);
  return null;
}
// Page header action: one contextual button for joining, checking or viewing the adviser.
export function StudentAdviserAction() {
  const { data, error, refresh } = useAdviserAssignment();
  const [open, setOpen] = useState(false);
  const labels = data ? adviserActionLabels[data.status] : { button: error ? 'Adviser' : 'Loading adviser…', title: 'Adviser' };
  return <>
    <Button type="button" variant="secondary" aria-haspopup="dialog" disabled={!data && !error} onClick={() => setOpen(true)}>{data?.status === 'assigned' ? <UserRound size={16} aria-hidden="true" /> : <UserPlus size={16} aria-hidden="true" />}{labels.button}</Button>
    <Modal closeIcon title={labels.title} open={open} onClose={() => setOpen(false)} className="student-adviser-dialog admin-modal">
      <div className="assignment-panel student-adviser-modal">
        {error ? <><p className="submit-field-error" role="alert">{error}</p><Button type="button" variant="quiet" onClick={refresh}>Try again</Button></>
          : data && <StudentAdviserDetails data={data} onJoined={refresh} />}
      </div>
    </Modal>
  </>;
}
