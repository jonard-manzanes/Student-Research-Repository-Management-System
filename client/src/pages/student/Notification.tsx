import { useCallback, useState } from "react";
import { Link } from "react-router";
import { StudentEmptyState, StudentPage, StudentSection } from "../../components/student/StudentUI";
import { Button, ErrorState, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getStudentDashboard } from "../../services/manuscriptService";
import { filterStudentUpdates, formatNotificationTimestamp } from "../../utils/studentNotifications";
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
  const updates = filterStudentUpdates(data?.updates ?? [], filter);
  return (
    <StudentPage title="Notifications" description="Follow manuscript feedback and recent updates in one place.">
      <StudentSection title="Notification center" description="Up to eight recent notifications and manuscript updates. Read filters apply only to notifications with a recorded read state." action={<Button onClick={refresh} disabled={isLoading}>Refresh</Button>}>
        <div className="student-filter-bar notification-filters" role="group" aria-label="Notification filters">
          {filters.map(item => <button key={item.value} type="button" className={"student-filter-button " + (filter === item.value ? "student-filter-selected" : "")} aria-pressed={filter === item.value} onClick={() => setFilter(item.value)}>{item.label}</button>)}
        </div>
        {isLoading ? <LoadingState label="Loading your notifications" /> : error ? <><ErrorState title="Could not load notifications" description={error} /><Button onClick={refresh}>Try again</Button></> : updates.length === 0 ? (
          <StudentEmptyState title={filter === "all" ? "No recent notifications" : "No " + filter + " notifications"}>No matching updates were returned in your recent activity.</StudentEmptyState>
        ) : <>
          <p className="notification-result-count" role="status">{updates.length} recent {updates.length === 1 ? "update" : "updates"}</p>
          <ul className="student-notification-list">
            {updates.map(update => {
              const manuscript = data?.recentManuscripts.find(item => item.id === update.manuscript_id);
              return <li key={update.event_id}>
                <article className={"student-notification-item " + (update.is_read === 0 ? "notification-unread" : "")}>
                  <div className="notification-heading">
                    <h3>{update.title}</h3>
                    <span className="notification-read-state">{update.is_read === 0 ? "Unread" : update.is_read === 1 ? "Read" : "Manuscript update"}</span>
                  </div>
                  <p>{update.description}</p>
                  <div className="notification-footer">
                    {update.manuscript_id !== null && <Link className="student-text-link" to={"/student/manuscripts/" + update.manuscript_id}>{manuscript?.title || "View manuscript #" + update.manuscript_id}</Link>}
                    <span className="notification-timestamp">{formatNotificationTimestamp(update.created_at)}</span>
                  </div>
                </article>
              </li>;
            })}
          </ul>
        </>}
      </StudentSection>
    </StudentPage>
  );
}
