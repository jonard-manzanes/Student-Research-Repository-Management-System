import { useCallback, useState } from "react";
import { Link } from "react-router";
import { StudentEmptyState, StudentPage } from "../../components/student/StudentUI";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getStudentDashboard } from "../../services/manuscriptService";
import { filterStudentUpdates, formatNotificationTimestamp, uniqueStudentUpdates, studentNotificationContent } from "../../utils/studentNotifications";
import type { NotificationFilter } from "../../types/studentManuscript";
import "./notifications.css";

const filters: { value: NotificationFilter; label: string }[] = [
  { value: "all", label: "All" }, { value: "unread", label: "Unread" }, { value: "read", label: "Read" },
];
export default function Notification() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getStudentDashboard(token, signal), [token]);
  const { data, isLoading, error, refresh } = useStudentResource(load);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const updates = filterStudentUpdates(uniqueStudentUpdates(data?.updates ?? []), filter);
  return (
    <StudentPage title="Notifications" description="Follow manuscript feedback and recent updates in one place.">
      <Card className="student-section student-notification-center">
        <div className="notification-center-header">
        {!isLoading && !error && data && <p className="notification-result-count" role="status">{updates.length} {updates.length === 1 ? "notification" : "notifications"}</p>}
        <div className="student-filter-bar notification-filters" role="group" aria-label="Notification filters">
          {filters.map(item => <button key={item.value} type="button" className={"student-filter-button " + (filter === item.value ? "student-filter-selected" : "")} aria-pressed={filter === item.value} onClick={() => setFilter(item.value)}>{item.label}</button>)}
        </div>
        </div>
        {isLoading ? <LoadingState label="Loading your notifications" /> : error ? <><ErrorState title="Could not load notifications" description={error} /><Button onClick={refresh}>Try again</Button></> : updates.length === 0 ? (
          <StudentEmptyState title={filter === "all" ? "No recent notifications" : "No " + filter + " notifications"}>No matching updates were returned in your recent activity.</StudentEmptyState>
        ) : <>
          <ul className="student-notification-list">
            {updates.map(update => {
              const manuscript = data?.recentManuscripts.find(item => item.id === update.manuscript_id);
              const content = studentNotificationContent(update, manuscript?.title);
              const destination = typeof update.manuscript_id === "number" && Number.isInteger(update.manuscript_id) && update.manuscript_id > 0 ? "/student/manuscripts/" + update.manuscript_id : null;
              return <li key={update.event_id}>
                <article className={"student-notification-item " + (update.is_read === 0 ? "notification-unread" : "")}>
                  <div className="notification-heading">
                    <h3>
                      {update.is_read === 0 && <span className="notification-unread-dot"><span className="sr-only">Unread: </span></span>}
                      {destination ? <Link className="notification-row-link" to={destination}>{content.title}</Link> : content.title}
                    </h3>
                    <span className="notification-timestamp">{formatNotificationTimestamp(update.created_at)}</span>
                  </div>
                  {content.description && <p className="notification-description">{content.description}</p>}
                  {content.relatedTitle && <p className="notification-manuscript-title" title={content.relatedTitle}>{content.relatedTitle}</p>}
                </article>
              </li>;
            })}
          </ul>
        </>}
      </Card>
    </StudentPage>
  );
}
