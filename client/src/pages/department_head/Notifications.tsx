import { useCallback, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { HeadContentState, HeadPage, HeadPaginationControls } from "../../components/workspace/HeadUI";
import { StudentEmptyState, StudentSection } from "../../components/student/StudentUI";
import { Button } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadNotifications, markHeadNotificationsRead } from "../../services/headWorkspaceService";
import type { HeadResource, HeadNotificationList } from "../../types/headWorkspace";
import { formatNotificationTimestamp } from "../../utils/studentNotifications";

export default function HeadNotifications({ resource: supplied }: { resource?: HeadResource<HeadNotificationList> }) {
  const { token } = useAuth();
  const [params, setParams] = useSearchParams();
  const filter = params.get("state") ?? "all";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const load = useCallback((signal: AbortSignal) => getHeadNotifications(token, filter, page, signal), [token, filter, page]);
  const resource = useHeadResource(load, supplied);
  const notifications = resource.data?.items ?? [];
  function update(name: string, value: string | number) {
    const next = new URLSearchParams(params);
    next.set(name, String(value));
    if (name !== "page") next.delete("page");
    setParams(next, { replace: true });
  }
  async function mark(id?: number) {
    if (busy) return;
    setBusy(true); setActionError("");
    try { await markHeadNotificationsRead(token, id); }
    catch (failure) { setActionError(failure instanceof Error ? failure.message : "Could not update notifications."); }
    finally { setBusy(false); }
  }
  return <HeadPage title="Department notifications" description="Review manuscript updates and department notices.">
    <StudentSection title="Notifications" action={resource.data && <Button disabled={busy || resource.isLoading || resource.data.unreadCount === 0} onClick={() => void mark()}>Mark all as read</Button>}>
      <div className="student-filter-bar head-notification-filters" role="group" aria-label="Notification filters">
        {(["all", "unread", "read"] as const).map(value => <button key={value} type="button" className={"student-filter-button " + (filter === value ? "student-filter-selected" : "")}
          aria-pressed={filter === value} onClick={() => update("state", value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}
      </div>
      {actionError && <p className="head-action-error" role="alert">{actionError}</p>}
      <HeadContentState resource={resource} unavailable="Department notifications are unavailable.">
        <p className="head-result-count" role="status">{resource.data?.unreadCount ?? 0} unread · {resource.data?.pagination.total ?? 0} matching notifications</p>
        {!notifications.length ? <StudentEmptyState title={filter === "all" ? "No notifications" : "No " + filter + " notifications"}>No matching recorded updates were returned.</StudentEmptyState> :
          <ul className="head-compact-list head-notifications">{notifications.map(item => <li key={item.id}>
            <article className={"head-notification-row" + (item.is_read === 0 ? " head-notification-unread" : "")}>
              <div className="head-notification-heading"><h3>{item.title}</h3>
                <span className="head-notification-state">{item.is_read === 0 ? "Unread" : item.is_read === 1 ? "Read" : "Read state not recorded"}</span></div>
              <p>{item.description}</p>
              <div className="head-notification-footer">
                <span>{formatNotificationTimestamp(item.created_at)}</span>
                {item.manuscript_id !== null && <Link className="student-text-link" to={"/head/manuscripts/" + item.manuscript_id}>View manuscript</Link>}
                {item.is_read === 0 && <Button variant="quiet" size="sm" disabled={busy} onClick={() => void mark(item.id)}>Mark as read</Button>}
              </div>
            </article>
          </li>)}</ul>}
        {resource.data && <HeadPaginationControls pagination={resource.data.pagination} onPage={value => update("page", value)} />}
      </HeadContentState>
    </StudentSection>
  </HeadPage>;
}
