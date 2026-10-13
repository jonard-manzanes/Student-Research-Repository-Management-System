import { useEffect, useRef, useState } from 'react';
import { Button, Card } from '../ui';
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
      showNotification('success', 'Your request is awaiting adviser approval.');
      onJoined?.(status);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : 'Unable to request an adviser.';
      setError(message); showNotification('error', message);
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
export function StudentAdviserDetails({ data }: { data: StudentAdviserStatus }) {
  if (data.status === 'assigned' && data.assignment) return <>
    <p><strong>{data.assignment.adviser_name}</strong> <span className="status-badge status-approved">Assigned</span></p>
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
    <AdviserJoinForm />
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
// Dashboard variant: an assigned adviser is announced once per login as a toast instead of a permanent card.
export function DashboardAdviserPanel() {
  const resource = useAdviserAssignment();
  const data = resource.data;
  useEffect(() => {
    if (!data || !consumeLoginNotice()) return;
    const assignment = data.status === 'assigned' ? data.assignment : null;
    if (assignment) showNotification('success', [`${assignment.adviser_name} Assigned`, assignment.department_name].filter(Boolean).join('\n'), undefined, 3000);
  }, [data]);
  if (resource.error) return <Card className="assignment-panel student-adviser-panel">
    <p className="submit-field-error" role="alert">{resource.error}</p><Button type="button" variant="quiet" onClick={resource.refresh}>Try again</Button>
  </Card>;
  if (!data || data.status === 'assigned') return null;
  return <Card className="assignment-panel student-adviser-panel"><StudentAdviserDetails data={data} /></Card>;
}
