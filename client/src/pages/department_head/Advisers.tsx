import { useCallback, useEffect, useState } from "react";
import { HeadContentState, HeadPage } from "../../components/workspace/HeadUI";
import { Button, Modal } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadAdviserPhoto, getHeadDashboard, removeHeadAdviser } from "../../services/headWorkspaceService";
import { showNotification } from "../../services/notificationService";
import type { HeadAdviserWorkload, HeadDashboardData, HeadResource } from "../../types/headWorkspace";
import { HeadAdviserAccountRequests } from '../../components/workspace/HeadAdviserAccountRequests';

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]!.toUpperCase()).join("");

/** Adviser photo, or their initials when there is none or it fails to load. */
function AdviserAvatar({ adviser }: { adviser: HeadAdviserWorkload }) {
  const { token } = useAuth();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!adviser.has_photo) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    getHeadAdviserPhoto(token, adviser.id, controller.signal)
      .then(blob => { if (blob && !controller.signal.aborted) { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); } })
      .catch(() => {}); // Initials remain when the photo cannot load.
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); setUrl(null); };
  }, [token, adviser.id, adviser.has_photo]);
  const className = "head-adviser-avatar" + (adviser.online ? " head-adviser-avatar-online" : "");
  return url ? <img className={className} src={url} alt={"Profile photo of " + adviser.name} />
    : <span className={className} aria-hidden="true">{initials(adviser.name)}</span>;
}

export default function HeadAdvisers({ resource: supplied }: { resource?: HeadResource<HeadDashboardData> }) {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getHeadDashboard(token, signal), [token]);
  const resource = useHeadResource(load, supplied);
  const data = !resource.isLoading && !resource.error ? resource.data : undefined;
  const [removing, setRemoving] = useState<HeadAdviserWorkload | null>(null);
  const [selected, setSelected] = useState<HeadAdviserWorkload | null>(null);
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

  return <HeadPage title="Advisers" description={data?.department.name}
    action={data && <HeadAdviserAccountRequests department={data.department} onChanged={resource.onRetry} />}>
      <HeadContentState resource={resource} unavailable="Adviser workload is unavailable.">
        {!advisers.length ? <div className="state-panel head-dashboard-empty"><p>No active advisers are assigned to this department.</p></div> :
          <ul className="head-adviser-cards">{advisers.map(adviser => <li className="head-adviser-card head-clickable-row" key={adviser.id} tabIndex={0} aria-label={`View adviser details: ${adviser.name}`}
            onClick={event => {
              if ((event.target as HTMLElement).closest('a, button, input, select, textarea')) return;
              setSelected(adviser);
            }}
            onKeyDown={event => {
              if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return;
              event.preventDefault();
              setSelected(adviser);
            }}>
            <AdviserAvatar adviser={adviser} />
            <div className="head-adviser-card-body">
              <span className="head-adviser-card-name">
                <strong>{adviser.name}</strong>
                <span className={"head-adviser-status" + (adviser.online ? " head-adviser-status-online" : "")}>
                  ({adviser.online === undefined ? "Status unavailable" : adviser.online ? "Online" : "Offline"})
                </span>
              </span>
              <span className="head-adviser-card-meta">{adviser.pendingReviews} pending reviews · {adviser.revisionRequests} revision requests</span>
            </div>
            <Button disabled={busy} type="button" variant="danger" size="sm" onClick={() => setRemoving(adviser)}>Remove</Button>
          </li>)}</ul>}
      </HeadContentState>
    {selected && <Modal title="Adviser details" open onClose={() => setSelected(null)} className="head-adviser-requests-modal"
      footer={<Button onClick={() => setSelected(null)}>Close</Button>}>
      <h3>{selected.name}</h3>
      <dl className="head-detail-grid">
        <div><dt>Department</dt><dd>{data?.department.name}</dd></div>
        <div><dt>Status</dt><dd>{selected.online === undefined ? 'Status unavailable' : selected.online ? 'Online' : 'Offline'}</dd></div>
        <div><dt>Assigned manuscripts</dt><dd>{selected.totalManuscripts}</dd></div>
        <div><dt>Pending reviews</dt><dd>{selected.pendingReviews}</dd></div>
        <div><dt>Revision requests</dt><dd>{selected.revisionRequests}</dd></div>
      </dl>
    </Modal>}
    <Modal title="Remove adviser" open={Boolean(removing)} onClose={() => setRemoving(null)} className="head-adviser-requests-modal"
      footer={<><Button disabled={busy} type="button" variant="quiet" onClick={() => setRemoving(null)}>Cancel</Button>
        <Button disabled={busy} type="button" variant="danger" onClick={remove}>Remove adviser</Button></>}>
      {actionError && <p role="alert">{actionError}</p>}
      <p>Remove <strong>{removing?.name}</strong> from {data?.department.name ?? 'your department'}?</p>
      <p className="submit-field-hint">They will no longer be able to sign in as an adviser. Reassign their students first; existing reviews and history are kept.</p>
    </Modal>
  </HeadPage>;
}
