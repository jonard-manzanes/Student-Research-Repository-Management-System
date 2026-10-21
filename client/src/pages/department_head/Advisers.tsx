import { useCallback, useState } from "react";
import { HeadContentState, HeadPage } from "../../components/workspace/HeadUI";
import { StudentSection } from "../../components/student/StudentUI";
import { Button, Modal } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadDashboard } from "../../services/headWorkspaceService";
import { showNotification } from "../../services/notificationService";
import type { HeadAdviserWorkload, HeadDashboardData, HeadResource } from "../../types/headWorkspace";
import { HeadAdviserAssignments } from '../../components/workspace/HeadAdviserAssignments';
import { HeadAdviserAccountRequests } from '../../components/workspace/HeadAdviserAccountRequests';

export default function HeadAdvisers({ resource: supplied }: { resource?: HeadResource<HeadDashboardData> }) {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getHeadDashboard(token, signal), [token]);
  const resource = useHeadResource(load, supplied);
  const data = !resource.isLoading && !resource.error ? resource.data : undefined;
  // Frontend only: removal hides the adviser locally until a backend endpoint exists.
  const [removedIds, setRemovedIds] = useState<number[]>([]);
  const [removing, setRemoving] = useState<HeadAdviserWorkload | null>(null);
  const advisers = data?.adviserWorkload.filter(adviser => !removedIds.includes(adviser.id)) ?? [];

  function remove() {
    if (!removing) return;
    setRemovedIds(current => [...current, removing.id]);
    showNotification('success', removing.name + ' was removed from the department.');
    setRemoving(null);
  }

  return <HeadPage title="Advisers" description="Approve adviser accounts, track workload and manage student assignments in your department."
    action={data && <HeadAdviserAccountRequests department={data.department} />}>
    <StudentSection title="Adviser workload" className="head-dashboard-section">
      <HeadContentState resource={resource} unavailable="Adviser workload is unavailable.">
        {!advisers.length ? <div className="state-panel head-dashboard-empty"><p>No active advisers are assigned to this department.</p></div> :
          <ul className="student-list head-compact-list">{advisers.map(adviser => <li className="head-attention-row" key={adviser.id}>
            <strong>{adviser.name}</strong>
            <span className="head-adviser-workload-meta">
              <span>{adviser.pendingReviews} pending reviews · {adviser.revisionRequests} revision requests</span>
              <Button type="button" variant="quiet" size="sm" onClick={() => setRemoving(adviser)}>Remove</Button>
            </span>
          </li>)}</ul>}
      </HeadContentState>
    </StudentSection>
    <HeadAdviserAssignments />
    <Modal title="Remove adviser" open={Boolean(removing)} onClose={() => setRemoving(null)} className="head-adviser-requests-modal"
      footer={<><Button type="button" variant="quiet" onClick={() => setRemoving(null)}>Cancel</Button>
        <Button type="button" variant="danger" onClick={remove}>Remove adviser</Button></>}>
      <p>Remove <strong>{removing?.name}</strong> from {data?.department.name ?? 'your department'}?</p>
      <p className="submit-field-hint">They will no longer be able to sign in as an adviser. Reassign their students under Adviser Assignments first; existing reviews and history are kept.</p>
    </Modal>
  </HeadPage>;
}
