import { NotificationMessage } from "../../components/Notifications";
import "../student/notifications.css";
import { useCallback, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { HeadContentState, HeadPage, HeadPaginationControls, HeadEmptyState } from "../../components/workspace/HeadUI";
import { Button, Card } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadNotifications, markHeadNotificationsRead } from "../../services/headWorkspaceService";
import type { HeadResource, HeadNotificationList } from "../../types/headWorkspace";
import { formatNotificationTimestamp, studentNotificationContent } from "../../utils/studentNotifications";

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
    <Card className="student-section student-notification-center" aria-label="Department notification list">
      <div className="notification-center-header">
        {!resource.isLoading && !resource.error && resource.data && notifications.length > 0 && <p className="notification-result-count" role="status">{resource.data.unreadCount} unread ? {resource.data.pagination.total} notifications</p>}
        <div className="student-filter-bar notification-filters" role="group" aria-label="Notification filters">
          {(["all", "unread", "read"] as const).map(value => <button key={value} type="button" className={"student-filter-button " + (filter === value ? "student-filter-selected" : "")}
            aria-pressed={filter === value} onClick={() => update("state", value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}
        </div>
        {resource.data && resource.data.unreadCount > 0 && <Button disabled={busy || resource.isLoading || resource.data.unreadCount === 0} onClick={() => void mark()}>Mark all as read</Button>}
      </div>
      {actionError && <NotificationMessage kind="error" message={actionError} onDismiss={() => setActionError("")} />}
      <HeadContentState resource={resource} unavailable="Department notifications are unavailable.">
        {!notifications.length ? <HeadEmptyState>{filter === "all" ? "No notifications to display." : "No " + filter + " notifications to display."}</HeadEmptyState> :
          <ul className="student-notification-list head-notifications">{notifications.map(item => {
            const content = studentNotificationContent(item);
            const destination = item.manuscript_id !== null ? "/head/manuscripts/" + item.manuscript_id : null;
            return <li key={item.id}>
              <article className={"student-notification-item " + (item.is_read === 0 ? "notification-unread head-notification-unread" : "")}>
                <div className="notification-heading">
                  <h3>
                    {item.is_read === 0 && <span className="notification-unread-dot"><span className="sr-only">Unread: </span></span>}
                    {destination ? <Link className="notification-row-link" to={destination}>{content.title}</Link> : content.title}
                  </h3>
                  <span className="notification-timestamp">{formatNotificationTimestamp(item.created_at)}</span>
                </div>
                {content.description && <p className="notification-description">{content.description}</p>}
                {content.relatedTitle && <p className="notification-manuscript-title" title={content.relatedTitle}>{content.relatedTitle}</p>}
                {item.is_read === null && <span className="head-note">Read state not recorded</span>}
                {item.is_read === 0 && <div className="head-notification-actions"><Button variant="quiet" size="sm" disabled={busy} onClick={() => void mark(item.id)}>Mark as read</Button></div>}
              </article>
            </li>;
          })}</ul>}
        {resource.data && <HeadPaginationControls pagination={resource.data.pagination} onPage={value => update("page", value)} />}
      </HeadContentState>
    </Card>
  </HeadPage>;
}
