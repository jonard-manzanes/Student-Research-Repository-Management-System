import { useCallback, type ReactNode } from "react";
import { Link } from "react-router";
import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getAdviserDashboard } from "../../services/adviserReviewService";
import type { AdviserDashboardActivity } from "../../types/adviserReview";
import type { ManuscriptStatus } from "../../types/studentManuscript";
import { formatManuscriptDate, manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";
import "./adviser-dashboard.css";

const PREVIEW_COUNT = 3;

const activityVerb: Record<AdviserDashboardActivity["kind"], string> = {
  submitted: "submitted",
  approved: "approved",
  revision_required: "requested revision on",
  rejected: "rejected",
};

const dateTime = (value: string | null) => {
  const time = value ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? time : 0;
};

function ManuscriptCard({ id, title, status, author, date }: { id: number; title: string; status: ManuscriptStatus; author: string; date: string | null }) {
  return <li>
    <Link className="adviser-dashboard-review" to={"/adviser/reviews/" + id}>
      <div className="adviser-dashboard-review-heading"><h3 title={title}>{title}</h3><span className={"status-badge status-" + manuscriptStatusTone(status)}>{manuscriptStatusLabels[status]}</span></div>
      <p className="adviser-dashboard-review-metadata">
        <span>{author}</span>
        {date && <><span aria-hidden="true">·</span><span>{date}</span></>}
      </p>
    </Link>
  </li>;
}

function DashboardSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section className="adviser-dashboard-queue-section" aria-labelledby={id}>
    <div className="adviser-dashboard-queue-header">
      <h2 id={id} className="adviser-dashboard-section-title">{title}</h2>
    </div>
    {children}
  </section>;
}

export default function AdviserDashboard() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAdviserDashboard(token, signal), [token]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const pending = [...(data?.manuscripts ?? [])]
    .sort((a, b) => dateTime(b.submitted_at) - dateTime(a.submitted_at) || b.id - a.id)
    .slice(0, PREVIEW_COUNT);
  const approved = (data?.recentlyApproved ?? []).slice(0, PREVIEW_COUNT);
  const activity = (data?.recentActivity ?? []).slice(0, PREVIEW_COUNT);
  const stats = data ? [
    { label: "Assigned Students", value: data.summary.assignedStudents, helper: "Distinct student authors assigned to you" },
    { label: "Awaiting Review", value: data.summary.pendingReviews, helper: "Manuscripts awaiting your review" },
    { label: "Requiring Revision", value: data.summary.revisionManuscripts ?? 0, helper: "Manuscripts returned for revision" },
  ] : [];
  return <WorkspacePage title="Dashboard" description="Review your assigned research, pending manuscripts, and recent activity.">
    {isLoading ? <Card><LoadingState label="Loading your adviser dashboard" /></Card> : error ?
      <Card><ErrorState title="Could not load adviser dashboard" description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && <>
      <div className="adviser-dashboard-stats adviser-dashboard-stats-three">
        {stats.map(stat => <Card key={stat.label} className={"role-card" + (stat.label === "Awaiting Review" && stat.value > 0 ? " staff-summary-attention" : "")}>
          <p className="adviser-dashboard-stat-label">{stat.label}</p>
          <strong className="adviser-dashboard-stat-value">{stat.value}</strong>
          <span className="role-summary-helper">{stat.helper}</span>
        </Card>)}
      </div>
      <DashboardSection id="adviser-pending-title" title="Pending Reviews">
        {!pending.length ? <p className="adviser-dashboard-empty">No manuscripts are waiting for your review.</p> : <>
          <ul className="adviser-dashboard-queue">
            {pending.map(m => <ManuscriptCard key={m.id} id={m.id} title={m.title} status={m.status} author={m.student_name}
              date={m.submitted_at ? "Submitted " + formatManuscriptDate(m.submitted_at) : null} />)}
          </ul>
          <Link className="student-text-link adviser-dashboard-more" to="/adviser/reviews">Go to pending reviews</Link>
        </>}
      </DashboardSection>
      <DashboardSection id="adviser-approved-title" title="Recently Approved">
        {!approved.length ? <p className="adviser-dashboard-empty">No approved manuscripts yet.</p> :
          <ul className="adviser-dashboard-queue">
            {approved.map(m => <ManuscriptCard key={m.id} id={m.id} title={m.title} status={m.status} author={m.student_name}
              date={m.approved_at ? "Approved " + formatManuscriptDate(m.approved_at) : null} />)}
          </ul>}
      </DashboardSection>
      <DashboardSection id="adviser-activity-title" title="Recent Manuscript Activity">
        {!activity.length ? <p className="adviser-dashboard-empty">No recent activity.</p> :
          <ul className="adviser-dashboard-activity">
            {activity.map(event => {
              const text = `${event.actor_name} ${activityVerb[event.kind]} “${event.title}”`;
              return <li key={event.id}>
                <Link to={"/adviser/reviews/" + event.manuscript_id} aria-label={text}>
                  <span className="adviser-dashboard-activity-text">{text}</span>
                  <span className="adviser-dashboard-activity-date">{formatManuscriptDate(event.occurred_at)}</span>
                </Link>
              </li>;
            })}
          </ul>}
      </DashboardSection>
    </>}
  </WorkspacePage>;
}
