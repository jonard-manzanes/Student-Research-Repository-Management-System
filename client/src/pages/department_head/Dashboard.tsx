import { useCallback, type ReactNode } from "react";
import { Link } from "react-router";
import { HeadContentState, HeadPage, HeadSummary } from "../../components/workspace/HeadUI";
import { Card } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadDashboard } from "../../services/headWorkspaceService";
import type { HeadDashboardData, HeadResource } from "../../types/headWorkspace";
import { formatNotificationTimestamp } from "../../utils/studentNotifications";
import { headActivityContent, latestHeadActivity } from "../../utils/headPresentation";
import { manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";

/** Section title and link sit above the bordered card that holds the rows. */
function DashboardBlock({ title, action, className = "", children }: { title: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return <section className={"head-dashboard-block " + className}>
    <div className="student-section-heading"><h2>{title}</h2>{action}</div>
    <Card className="head-dashboard-section">{children}</Card>
  </section>;
}

export default function HeadDashboard({ resource: supplied }: { resource?: HeadResource<HeadDashboardData> }) {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getHeadDashboard(token, signal), [token]);
  const resource = useHeadResource(load, supplied);
  const data = !resource.isLoading && !resource.error ? resource.data : undefined;
  return <HeadPage title="Dashboard" description="Track department research and the manuscripts that need your attention.">
    <HeadSummary items={[
      { label: "Active Manuscripts", value: data?.summary.activeManuscripts },
      { label: "Pending Final Reviews", value: data?.summary.pendingFinalReviews, attention: Boolean(data?.summary.pendingFinalReviews) },
      { label: "Approved Manuscripts", value: data?.summary.approvedManuscripts },
    ]} />
    <DashboardBlock title="Requires Attention" className="head-attention-section" action={<Link className="student-text-link" to="/head/manuscripts">All manuscripts</Link>}>
        <HeadContentState resource={resource} unavailable="The department review queue is unavailable.">
          {!data?.attention.length ? <div className="state-panel head-dashboard-empty"><p>No pending final reviews or department revision requests were returned</p></div> :
            <ul className="student-list head-compact-list">{data.attention.map(item => <li key={item.id}>
              <Link className="head-attention-row" to={"/head/manuscripts/" + item.id}>
                <strong className="head-title-clamp">{item.title}</strong><span className={"status-badge status-" + manuscriptStatusTone(item.status)}>{manuscriptStatusLabels[item.status]}</span>
              </Link>
            </li>)}</ul>}
        </HeadContentState>
      </DashboardBlock>
    {data && <DashboardBlock title="Recent Activity" action={<Link className="student-text-link" to="/head/notifications">Notifications{data.unreadCount > 0 ? " (" + data.unreadCount + " unread)" : ""}</Link>}>
        {!data.activity.length ? <div className="state-panel head-dashboard-empty"><p>No department manuscript activity is recorded.</p></div> :
          <ul className="student-list head-compact-list">{latestHeadActivity(data.activity).map(item => {
            const content = headActivityContent(item);
            return <li key={item.event_id}><div className="student-list-row head-activity-row">
              <div className="head-activity-heading"><h3>{content.heading}</h3><span>{formatNotificationTimestamp(item.created_at)}</span></div>
              <p className="head-title-clamp">{item.manuscript_id ? <Link to={"/head/manuscripts/" + item.manuscript_id}>{content.manuscriptTitle}</Link> : content.manuscriptTitle}</p>
              {content.summary && <p>{content.summary}</p>}
            </div></li>;
          })}</ul>}
      </DashboardBlock>}
  </HeadPage>;
}
