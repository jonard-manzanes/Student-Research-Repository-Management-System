import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Modal } from '../ui';
import { StudentSection } from '../student/StudentUI';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { changeStudentAdviser, getHeadAssignments, getHeadAssignmentStudent } from '../../services/adviserAssignmentService';
import { showNotification } from '../../services/notificationService';
import { formatManuscriptDate, manuscriptStatusLabels } from '../../utils/studentManuscript';
import type { HeadAssignmentDetail, HeadAssignmentStudent } from '../../types/adviserAssignment';
import type { ManuscriptStatus } from '../../types/studentManuscript';
import '../student/adviser-assignment.css';

export function HeadAdviserAssignments() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getHeadAssignments(token, signal), [token]);
  const resource = useStudentResource(load, true);
  const refresh = resource.refresh;
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 30000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<HeadAssignmentStudent | null>(null);
  const [detail, setDetail] = useState<HeadAssignmentDetail | null>(null);
  const [adviserId, setAdviserId] = useState('');
  const [reason, setReason] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const guard = useRef(false);
  const selectionRequest = useRef<AbortController | null>(null);
  useEffect(() => () => selectionRequest.current?.abort(), []);
  const students = resource.data?.students.filter(student =>
    (filter === 'all' || (filter === 'none' ? !student.adviser_id : String(student.adviser_id) === filter)) &&
    student.name.toLowerCase().includes(search.trim().toLowerCase())) || [];
  async function manage(student: HeadAssignmentStudent) {
    selectionRequest.current?.abort();
    const controller = new AbortController(); selectionRequest.current = controller;
    setSelected(student); setDetail(null); setError(''); setReason(''); setAcknowledged(false); setAdviserId(String(student.adviser_id || ''));
    try {
      const current = await getHeadAssignmentStudent(token, student.id, controller.signal);
      if (controller.signal.aborted) return;
      setDetail(current); setAdviserId(String(current.assignment?.adviser_id || ''));
    } catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Unable to load assignment.'); }
  }
  async function save() {
    if (!selected || !detail || guard.current) return;
    guard.current = true; setBusy(true); setError('');
    try {
      await changeStudentAdviser(token, selected.id, { adviserId: adviserId ? Number(adviserId) : null,
        expectedAssignmentId: detail.assignment?.id || null, reason,
        ...(detail.activeManuscripts.length ? { reviewHandling: 'retain-existing', acknowledgedManuscriptIds: detail.activeManuscripts.map(manuscript => manuscript.id) } : {}) });
      showNotification('success', 'Adviser assignment updated. Existing manuscript reviewers were retained.');
      setSelected(null); resource.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to change assignment.');
      // Refresh the required acknowledgment when submissions or assignments changed concurrently.
      try { setDetail(await getHeadAssignmentStudent(token, selected.id)); setAcknowledged(false); } catch { setDetail(null); }
    } finally { guard.current = false; setBusy(false); }
  }
  return <StudentSection title="Adviser Assignments" description="Manage assignments within your department. Existing manuscript reviewers remain responsible for their reviews.">
    {resource.error ? <><p className="submit-field-error">{resource.error}</p><Button onClick={resource.refresh}>Try again</Button></>
      : !resource.data ? <p className="submit-field-hint">Loading assignments…</p> : <>
        <div className="assignment-head-filters">
          <div className="submit-field"><label htmlFor="assignment-adviser-filter">Adviser</label><select id="assignment-adviser-filter" value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="all">All advisers</option><option value="none">Not assigned</option>{resource.data.advisers.map(adviser => <option key={adviser.id} value={adviser.id}>{adviser.name}</option>)}
          </select></div>
          <div className="submit-field"><label htmlFor="assignment-student-search">Search students</label><input id="assignment-student-search" value={search} onChange={event => setSearch(event.target.value)} /></div>
        </div>
        {students.length ? students.map(student => <div className="assignment-request" key={student.id}>
          <div><strong>{student.name}</strong><p className="submit-field-hint">{student.program_name || 'Program not assigned'} · {student.adviser_name || 'Not Assigned'}</p></div>
          <Button type="button" variant="quiet" size="sm" onClick={() => void manage(student)}>Manage assignment</Button>
        </div>) : <p className="submit-field-hint">No matching students.</p>}
        <h3>Pending join requests</h3>
        {resource.data.pendingRequests.length ? resource.data.pendingRequests.map(request => <div className="assignment-request" key={request.id}>
          <div><strong>{request.student_name}</strong><p className="submit-field-hint">{request.program_name} · {request.adviser_name} · {formatManuscriptDate(request.created_at)}</p></div>
          <span className="status-badge status-in-review">Pending Approval</span>
        </div>) : <p className="submit-field-hint">No pending requests.</p>}
      </>}
    <Modal title={selected ? 'Adviser assignment · ' + selected.name : 'Adviser assignment'} open={Boolean(selected)} onClose={() => {
      if (busy) return; selectionRequest.current?.abort(); setSelected(null);
    }} footer={<><Button type="button" variant="quiet" disabled={busy} onClick={() => { selectionRequest.current?.abort(); setSelected(null); }}>Cancel</Button>
      <Button type="button" disabled={busy || !detail || reason.trim().length < 5 || (detail.activeManuscripts.length > 0 && !acknowledged) || (Number(adviserId) || null) === (detail.assignment?.adviser_id || null)}
        onClick={() => void save()}>{busy ? 'Saving…' : 'Save assignment'}</Button></>}>
      {error && <p className="submit-field-error" role="alert">{error}</p>}
      {!detail ? <p className="submit-field-hint">{error ? 'Close and reopen to retry.' : 'Loading current assignment and active manuscripts…'}</p> : <>
        <div className="submit-field"><label htmlFor="reassign-adviser">Research adviser</label><select id="reassign-adviser" value={adviserId} disabled={busy} onChange={event => setAdviserId(event.target.value)}>
          <option value="">Remove assignment</option>{resource.data?.advisers.map(adviser => <option key={adviser.id} value={adviser.id}>{adviser.name}</option>)}
        </select></div>
        <div className="submit-field"><label htmlFor="assignment-reason">Reason</label><textarea id="assignment-reason" rows={3} maxLength={1000} value={reason} disabled={busy} onChange={event => setReason(event.target.value)} /></div>
        {detail.activeManuscripts.length > 0 && <>
          <p className="submit-field-hint">These active manuscripts will retain their current advisers, review stages, deadlines and history:</p>
          <ul className="assignment-review-list">{detail.activeManuscripts.map(manuscript => <li key={manuscript.id}>{manuscript.title} · {manuscriptStatusLabels[manuscript.status as ManuscriptStatus] || manuscript.status}</li>)}</ul>
          <label><input type="checkbox" checked={acknowledged} disabled={busy} onChange={event => setAcknowledged(event.target.checked)} /> I have reviewed these manuscripts and explicitly retain their existing reviewers. The new assignment applies to future submissions.</label>
        </>}
      </>}
    </Modal>
  </StudentSection>;
}
