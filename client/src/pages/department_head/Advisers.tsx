import { useCallback, useState } from "react";
import { HeadContentState, HeadPage } from "../../components/workspace/HeadUI";
import { StudentSection } from "../../components/student/StudentUI";
import { Button, Modal } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadDashboard, removeHeadAdviser } from "../../services/headWorkspaceService";
import { showNotification } from "../../services/notificationService";
import type { HeadAdviserWorkload, HeadDashboardData, HeadResource } from "../../types/headWorkspace";
import { HeadAdviserAssignments } from '../../components/workspace/HeadAdviserAssignments';
import { HeadAdviserAccountRequests } from '../../components/workspace/HeadAdviserAccountRequests';

export default function HeadAdvisers({ resource: supplied }: { resource?: HeadResource<HeadDashboardData> }) {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getHeadDashboard(token, signal), [token]);
  const resource = useHeadResource(load, supplied);
  const data = !resource.isLoading && !resource.error ? resource.data : undefined;
  const [removing, setRemoving] = useState<HeadAdviserWorkload | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const advisers = data?.adviserWorkload ?? [];
  async function remove() {
    if (!removing || busy) return;
    setBusy(true); setActionError('');
    try {
      await removeHeadAdviser(token, removing.id);
      showNotification('success', removing.name + ' was removed from the department.');
      setRemoving(null); resource.onRetry?.();
    } catch (failure) { setActionError(failure instanceof Error ? failure.message : 'Unable to remove adviser.'); }
    finally { setBusy(false); }
  }

  return <HeadPage title="Advisers" description="Approve adviser accounts, track workload and manage student assignments in your department."
    action={data && <HeadAdviserAccountRequests department={data.department} onChanged={resource.onRetry} />}>
    <StudentSection title="Adviser workload" className="head-dashboard-section">
      <HeadContentState resource={resource} unavailable="Adviser workload is unavailable.">
        {!advisers.length ? <div className="state-panel head-dashboard-empty"><p>No active advisers are assigned to this department.</p></div> :
          <ul className="student-list head-compact-list">{advisers.map(adviser => <li className="head-attention-row" key={adviser.id}>
            <strong>{adviser.name}</strong>
            <span className="head-adviser-workload-meta">
              <span>{adviser.pendingReviews} pending reviews · {adviser.revisionRequests} revision requests</span>
              <Button disabled={busy} type="button" variant="quiet" size="sm" onClick={() => setRemoving(adviser)}>Remove</Button>
            </span>
          </li>)}</ul>}
      </HeadContentState>
    </StudentSection>
    <HeadAdviserAssignments />
    <Modal title="Remove adviser" open={Boolean(removing)} onClose={() => setRemoving(null)} className="head-adviser-requests-modal"
      footer={<><Button disabled={busy} type="button" variant="quiet" onClick={() => setRemoving(null)}>Cancel</Button>
        <Button disabled={busy} type="button" variant="danger" onClick={remove}>Remove adviser</Button></>}>
      {actionError && <p role="alert">{actionError}</p>}
      <p>Remove <strong>{removing?.name}</strong> from {data?.department.name ?? 'your department'}?</p>
      <p className="submit-field-hint">They will no longer be able to sign in as an adviser. Reassign their students under Adviser Assignments first; existing reviews and history are kept.</p>
    </Modal>
  </HeadPage>;
}
