import { useCallback, useState } from "react";
import { NotificationFilters, NotificationItem } from "../../components/student/NotificationUI";
import { StudentEmptyState, StudentPage } from "../../components/student/StudentUI";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getStudentDashboard } from "../../services/manuscriptService";
import { filterStudentUpdates, uniqueStudentUpdates } from "../../utils/studentNotifications";
import type { NotificationFilter } from "../../types/studentManuscript";
import "./notifications.css";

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
        <NotificationFilters value={filter} onChange={setFilter} />
        </div>
        {isLoading ? <LoadingState label="Loading your notifications" /> : error ? <><ErrorState title="Could not load notifications" description={error} /><Button onClick={refresh}>Try again</Button></> : updates.length === 0 ? (
          <StudentEmptyState title={filter === "all" ? "No recent notifications" : "No " + filter + " notifications"}>No matching updates were returned in your recent activity.</StudentEmptyState>
        ) : <>
          <ul className="student-notification-list">
            {updates.map(update => {
              const manuscript = data?.recentManuscripts.find(item => item.id === update.manuscript_id);
              const destination = typeof update.manuscript_id === "number" && Number.isInteger(update.manuscript_id) && update.manuscript_id > 0 ? "/student/manuscripts/" + update.manuscript_id : null;
              return <li key={update.event_id}>
                <NotificationItem update={update} destination={destination} manuscriptTitle={manuscript?.title} />
              </li>;
            })}
          </ul>
        </>}
      </Card>
    </StudentPage>
  );
}
