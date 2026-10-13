import { useEffect, useRef, useState } from 'react';
import { Button, Card, Modal } from '../ui';
import { useAuth } from '../../hooks/useAuth';
import { useAdviserAssignment } from '../../hooks/useAdviserAssignment';
import { requestAdviser } from '../../services/adviserAssignmentService';
import { consumeLoginNotice, showNotification } from '../../services/notificationService';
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
    if (!/^ADV-[A-F0-9]{16}$/.test(code.trim().toUpperCase())) { setError('Enter the complete join code provided by your adviser.'); return; }
    guard.current = true; setBusy(true); setError('');
    try {
      const status = await requestAdviser(token, code);
      setSubmitted(true);
      showNotification('success', 'Your request is awaiting adviser approval.', undefined, 3000);
      onJoined?.(status);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : 'Unable to request an adviser.';
      setError(message); showNotification('error', message, undefined, 3000);
    } finally { guard.current = false; setBusy(false); }
  }
  return submitted ? <p className="submit-field-hint" role="status">Request submitted. Awaiting adviser approval.</p> : <div>
    <div className="assignment-join-form">
      <div className="submit-field"><label htmlFor="adviser-join-code">Adviser Join Code</label>
        <input id="adviser-join-code" value={code} maxLength={40} autoComplete="off" placeholder="ADV-…" disabled={busy}
          aria-invalid={Boolean(error)} onChange={event => setCode(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter') { event.preventDefault(); void join(); }
          }} /></div>
      <Button type="button" disabled={busy || !token || !code.trim()} onClick={() => void join()}>{busy ? 'Requesting…' : 'Join Adviser'}</Button>
    </div>
    {error && <p className="submit-field-error" role="alert">{error}</p>}
  </div>;
}
export function StudentAdviserDetails({ data, onJoined }: { data: StudentAdviserStatus; onJoined?: (status: StudentAdviserStatus) => void }) {
  if (data.status === 'assigned' && data.assignment) return <>
    <div className="student-adviser-heading">
      <p className="student-adviser-name">
        {Boolean(data.assignment.adviser_active) && data.assignment.adviser_online === true && <span className="adviser-active-dot" role="img" aria-label="Adviser is online" title="Online" />}
        <strong>{data.assignment.adviser_name}</strong>
      </p>
      <span className="status-badge status-approved">Assigned</span>
    </div>
    <p className="submit-field-hint">{data.assignment.department_name}</p>
    {!data.canSubmit && <p className="submit-field-error">This assignment is unavailable for submission. Contact your Department Head.</p>}
  </>;
  if (data.status === 'pending' && data.request) return <>
    <p><strong>{data.request.adviser_name}</strong> <span className="status-badge status-in-review">Pending Approval</span></p>
    <p className="submit-field-hint">{data.request.department_name} · Requested {formatManuscriptDate(data.request.created_at)}</p>
    <p className="submit-field-hint">Your request is awaiting adviser approval.</p>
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
  pending: { button: 'Pending Approval', title: 'Adviser Request' },
  rejected: { button: 'Join Adviser', title: 'Join Adviser' },
  unassigned: { button: 'Join Adviser', title: 'Join Adviser' },
};
// Dashboard: assigned students get a one-time toast after sign-in instead of a permanent adviser card.
export function AdviserLoginNotice() {
  const { data } = useAdviserAssignment();
  useEffect(() => {
    if (!data || !consumeLoginNotice()) return;
    const assignment = data.status === 'assigned' ? data.assignment : null;
    if (assignment) showNotification('success', [`${assignment.adviser_name} Assigned`, assignment.department_name].filter(Boolean).join('\n'), undefined, 3000);
  }, [data]);
  return null;
}
// Page header action: one contextual button for joining, checking or viewing the adviser.
export function StudentAdviserAction() {
  const { data, error, refresh } = useAdviserAssignment();
  const [open, setOpen] = useState(false);
  const labels = data ? adviserActionLabels[data.status] : { button: error ? 'Adviser' : 'Loading adviser…', title: 'Adviser' };
  return <>
    <Button type="button" variant="secondary" aria-haspopup="dialog" disabled={!data && !error} onClick={() => setOpen(true)}>{labels.button}</Button>
    <Modal title={labels.title} open={open} onClose={() => setOpen(false)}>
      <div className="assignment-panel student-adviser-modal">
        {error ? <><p className="submit-field-error" role="alert">{error}</p><Button type="button" variant="quiet" onClick={refresh}>Try again</Button></>
          : data && <StudentAdviserDetails data={data} onJoined={refresh} />}
      </div>
    </Modal>
  </>;
}
