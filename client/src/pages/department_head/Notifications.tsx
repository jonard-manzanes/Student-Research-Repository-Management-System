import { NotificationMessage } from "../../components/Notifications";
import "../student/notifications.css";
import { useCallback, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { HeadContentState, HeadPage, HeadPaginationControls, HeadEmptyState } from "../../components/workspace/HeadUI";
import { Button, Card } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadNotifications, markHeadNotificationsRead } from "../../services/headWorkspaceService";
import type { HeadResource, HeadNotificationList } from "../../types/headWorkspace";
import { NotificationFilters, NotificationItem } from "../../components/student/NotificationUI";

export default function HeadNotifications({ resource: supplied }: { resource?: HeadResource<HeadNotificationList> }) {
  const { token } = useAuth();
  const [params, setParams] = useSearchParams();
  const state = params.get("state");
  const filter = state === "read" || state === "unread" ? state : "all";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const marking = useRef(false);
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
    if (marking.current) return;
    marking.current = true;
    setBusy(true); setActionError("");
    try {
      await markHeadNotificationsRead(token, id);
      if (page > 1) update("page", 1);
      resource.onRetry?.();
    }
    catch (failure) { setActionError(failure instanceof Error ? failure.message : "Could not update notifications."); }
    finally { marking.current = false; setBusy(false); }
  }
  return <HeadPage title="Notifications" description="Follow manuscript feedback and recent updates in one place.">
    <Card className="student-section student-notification-center" aria-label="Department notification list">
      <div className="notification-center-header">
        {!resource.isLoading && !resource.error && resource.data && <p className="notification-result-count" role="status">{resource.data.pagination.total} {resource.data.pagination.total === 1 ? "notification" : "notifications"}</p>}
        <NotificationFilters value={filter} disabled={busy} onChange={value => update("state", value)} />
        {resource.data && resource.data.unreadCount > 0 && <Button disabled={busy || resource.isLoading || resource.data.unreadCount === 0} onClick={() => void mark()}>Mark all as read</Button>}
      </div>
      {actionError && <NotificationMessage kind="error" message={actionError} onDismiss={() => setActionError("")} />}
      <HeadContentState resource={resource} unavailable="Department notifications are unavailable.">
        {!notifications.length ? <HeadEmptyState>{filter === "all" ? "No notifications to display." : "No " + filter + " notifications to display."}</HeadEmptyState> :
          <ul className="student-notification-list head-notifications">{notifications.map(item => {
            const destination = item.type === "adviser_account_request" ? "/head/advisers" : item.manuscript_id !== null ? "/head/manuscripts/" + item.manuscript_id : null;
            return <li key={item.id}>
              <NotificationItem update={item} destination={destination}>
                {item.is_read === null && <span className="head-note">Read state not recorded</span>}
                {item.is_read === 0 && <div className="head-notification-actions"><Button variant="quiet" size="sm" disabled={busy} onClick={() => void mark(item.id)}>Mark as read</Button></div>}
              </NotificationItem>
            </li>;
          })}</ul>}
        {resource.data && <HeadPaginationControls pagination={resource.data.pagination} onPage={value => update("page", value)} />}
      </HeadContentState>
    </Card>
  </HeadPage>;
}
