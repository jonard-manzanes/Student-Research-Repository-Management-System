import { useCallback } from "react";
import { Link } from "react-router";
import { HeadContentState, HeadPage, HeadSummary } from "../../components/workspace/HeadUI";
import { StudentEmptyState, StudentSection } from "../../components/student/StudentUI";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadDashboard } from "../../services/headWorkspaceService";
import type { HeadDashboardData, HeadResource } from "../../types/headWorkspace";
import { formatNotificationTimestamp } from "../../utils/studentNotifications";
import { headActivityContent, latestHeadActivity } from "../../utils/headPresentation";
import { manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";

export default function HeadDashboard({ resource: supplied }: { resource?: HeadResource<HeadDashboardData> }) {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getHeadDashboard(token, signal), [token]);
  const resource = useHeadResource(load, supplied);
  const data = !resource.isLoading && !resource.error ? resource.data : undefined;
  return <HeadPage>
    <HeadSummary items={[
      { label: "Active Manuscripts", value: data?.summary.activeManuscripts },
      { label: "Pending Final Reviews", value: data?.summary.pendingFinalReviews },
      { label: "Approved Manuscripts", value: data?.summary.approvedManuscripts },
    ]} />
    <StudentSection title="Requires Attention" className="head-attention-section" action={<Link className="student-text-link" to="/head/manuscripts">All manuscripts</Link>}>
      <HeadContentState resource={resource} unavailable="The department review queue is unavailable.">
        {!data?.attention.length ? <StudentEmptyState title="No manuscripts requiring attention">No pending final reviews or department revision requests were returned.</StudentEmptyState> :
          <ul className="head-compact-list">{data.attention.map(item => <li key={item.id}>
            <Link className="head-attention-row" to={"/head/manuscripts/" + item.id}>
              <strong className="head-title-clamp">{item.title}</strong><span className={"status-badge status-" + manuscriptStatusTone(item.status)}>{manuscriptStatusLabels[item.status]}</span>
            </Link>
          </li>)}</ul>}
      </HeadContentState>
    </StudentSection>
    {data && <>
      <StudentSection title="Adviser workload">
        {!data.adviserWorkload.length ? <StudentEmptyState title="No assigned advisers">No active advisers are assigned to this department.</StudentEmptyState> :
          <ul className="head-compact-list">{data.adviserWorkload.map(adviser => <li className="head-attention-row" key={adviser.id}>
            <strong>{adviser.name}</strong><span>{adviser.pendingReviews} pending reviews · {adviser.revisionRequests} revision requests</span>
          </li>)}</ul>}
      </StudentSection>
      <StudentSection title="Recent Activity" action={<Link className="student-text-link" to="/head/notifications">Notifications{data.unreadCount > 0 ? " (" + data.unreadCount + " unread)" : ""}</Link>}>
        {!data.activity.length ? <StudentEmptyState title="No recent activity">No department manuscript activity is recorded.</StudentEmptyState> :
          <ul className="head-compact-list">{latestHeadActivity(data.activity).map(item => {
            const content = headActivityContent(item);
            return <li key={item.event_id}><div className="head-activity-row">
              <h3>{content.heading}</h3>
              <p className="head-title-clamp">{item.manuscript_id ? <Link to={"/head/manuscripts/" + item.manuscript_id}>{content.manuscriptTitle}</Link> : content.manuscriptTitle}</p>
              {content.summary && <p>{content.summary}</p>}
              <span>{formatNotificationTimestamp(item.created_at)}</span>
            </div></li>;
          })}</ul>}
      </StudentSection>
    </>}
  </HeadPage>;
}
