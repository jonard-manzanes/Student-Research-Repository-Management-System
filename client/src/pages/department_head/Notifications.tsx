import { useState } from "react";
import { Link } from "react-router";
import { HeadContentState, HeadPage } from "../../components/workspace/HeadUI";
import { StudentEmptyState, StudentSection } from "../../components/student/StudentUI";
import type { HeadResource } from "../../types/headWorkspace";
import type { NotificationFilter, StudentDashboardData } from "../../types/studentManuscript";
import { filterStudentUpdates, formatNotificationTimestamp } from "../../utils/studentNotifications";

export default function HeadNotifications({ resource }: { resource?: HeadResource<StudentDashboardData["updates"]> }) {
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const available = resource?.data !== undefined && !resource.isLoading && !resource.error;
  const notifications = filterStudentUpdates(resource?.data ?? [], filter);
  return <HeadPage title="Department notifications" description="Review manuscript updates and department notices.">
    <StudentSection title="Notifications">
      <div className="student-filter-bar head-notification-filters" role="group" aria-label="Notification filters">
        {(["all", "unread", "read"] as const).map(value => <button key={value} type="button" className={"student-filter-button " + (filter === value ? "student-filter-selected" : "")}
          disabled={!available} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}
      </div>
      <HeadContentState resource={resource} unavailable="Department notifications and their read states are not available in this workspace.">
        {!notifications.length ? <StudentEmptyState title={filter === "all" ? "No notifications" : "No " + filter + " notifications"}>No matching recorded updates were returned.</StudentEmptyState> :
          <ul className="head-compact-list head-notifications">{notifications.map(item => <li key={item.event_id}>
            <article className={"head-notification-row" + (item.is_read === 0 ? " head-notification-unread" : "")}>
              <div className="head-notification-heading"><h3>{item.title}</h3>
                <span className="head-notification-state">{item.is_read === 0 ? "Unread" : item.is_read === 1 ? "Read" : "Read state not recorded"}</span></div>
              <p>{item.description}</p>
              <div className="head-notification-footer">
                <span>{formatNotificationTimestamp(item.created_at)}</span>
                {item.manuscript_id !== null && <Link className="student-text-link" to={"/head/manuscripts/" + item.manuscript_id}>View manuscript</Link>}
              </div>
            </article>
          </li>)}</ul>}
      </HeadContentState>
    </StudentSection>
  </HeadPage>;
}
