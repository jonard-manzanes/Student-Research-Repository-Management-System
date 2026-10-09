import { Link } from "react-router";
import { HeadContentState, HeadPage, HeadSummary } from "../../components/workspace/HeadUI";
import { StudentEmptyState, StudentSection } from "../../components/student/StudentUI";
import type { HeadResource } from "../../types/headWorkspace";
import type { StudentDashboardData, StudentManuscriptDetail } from "../../types/studentManuscript";
import { formatNotificationTimestamp } from "../../utils/studentNotifications";
import { manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";

export default function HeadDashboard({ resource, activity }: {
  resource?: HeadResource<StudentManuscriptDetail[]>;
  activity?: StudentDashboardData["updates"];
}) {
  const manuscripts = !resource?.isLoading && !resource?.error ? resource?.data : undefined;
  const attention = manuscripts?.filter(item => item.status === "under_department_head_review" || item.status === "department_head_revision_required") ?? [];
  return <HeadPage title="Department head dashboard" description="Monitor research progress and final reviews.">
    <HeadSummary items={[
      { label: "Research overview", value: manuscripts?.length },
      { label: "Pending final reviews", value: manuscripts?.filter(item => item.status === "under_department_head_review").length },
      { label: "Approved manuscripts", value: manuscripts?.filter(item => item.status === "approved").length },
      { label: "Adviser workload" },
    ]} />
    <StudentSection title="Manuscripts Requiring Attention" action={<Link className="student-text-link" to="/head/manuscripts">All manuscripts</Link>}>
      <HeadContentState resource={resource} unavailable="The department review queue is not available in this workspace.">
        {attention.length === 0 ? <StudentEmptyState title="No manuscripts requiring attention">No pending final reviews or department revision requests were returned.</StudentEmptyState> :
          <ul className="head-compact-list">{attention.map(item => <li key={item.id}>
            <Link className="head-attention-row" to={"/head/manuscripts/" + item.id}>
              <strong>{item.title}</strong><span className={"status-badge status-" + manuscriptStatusTone(item.status)}>{manuscriptStatusLabels[item.status]}</span>
            </Link>
          </li>)}</ul>}
      </HeadContentState>
    </StudentSection>
    {activity !== undefined && <StudentSection title="Recent Activity">
      {activity.length === 0 ? <StudentEmptyState title="No recent activity">No recorded department activity was returned.</StudentEmptyState> :
        <ul className="head-compact-list">{activity.slice(0, 5).map(item => <li key={item.event_id}>
          <div className="head-activity-row"><h3>{item.manuscript_id ? <Link to={"/head/manuscripts/" + item.manuscript_id}>{item.title}</Link> : item.title}</h3>
            <p>{item.description}</p><span>{formatNotificationTimestamp(item.created_at)}</span></div>
        </li>)}</ul>}
    </StudentSection>}
    <StudentSection title="Quick access">
      <nav className="head-quick-access" aria-label="Department quick access">
        <Link className="student-text-link" to="/head/manuscripts">Department manuscripts</Link>
        <Link className="student-text-link" to="/head/analytics">Department analytics</Link>
      </nav>
    </StudentSection>
  </HeadPage>;
}
