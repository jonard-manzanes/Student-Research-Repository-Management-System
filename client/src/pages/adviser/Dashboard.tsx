import { useCallback } from "react";
import { Link } from "react-router";
import { WorkspaceEmptyState, WorkspacePage } from "../../components/workspace/WorkspaceUI";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getAdviserDashboard } from "../../services/adviserReviewService";
import { formatManuscriptDate, manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";
import "./adviser-dashboard.css";

export default function AdviserDashboard() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAdviserDashboard(token, signal), [token]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const reviewQueue = [...(data?.manuscripts ?? [])].sort((a, b) => {
    const submittedTime = (value: string | null) => {
      const time = value ? Date.parse(value) : NaN;
      return Number.isFinite(time) ? time : 0;
    };
    return submittedTime(b.submitted_at) - submittedTime(a.submitted_at) || b.id - a.id;
  }).slice(0, 5);
  const stats = data ? [
    { label: "Pending Reviews", value: data.summary.pendingReviews, helper: "Manuscripts awaiting your review" },
    { label: "Revision Requests", value: data.summary.revisionRequests, helper: "Active requests you issued" },
    { label: "Approved Manuscripts", value: data.summary.approvedManuscripts, helper: "Distinct manuscripts you have approved" },
    { label: "Assigned Students", value: data.summary.assignedStudents, helper: "Distinct student authors assigned to you" },
  ] : [];
  return <WorkspacePage>
    {isLoading ? <Card><LoadingState label="Loading your adviser dashboard" /></Card> : error ?
      <Card><ErrorState title="Could not load adviser dashboard" description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && <>
      <div className="adviser-dashboard-stats">
        {stats.map(stat => <Card key={stat.label} className="role-card">
          <p className="adviser-dashboard-stat-label">{stat.label}</p>
          <strong className="adviser-dashboard-stat-value">{stat.value}</strong>
          <span className="role-summary-helper">{stat.helper}</span>
        </Card>)}
      </div>
      <section className="adviser-dashboard-queue-section" aria-labelledby="adviser-review-queue-title">
        <div className="adviser-dashboard-queue-header">
          <h2 id="adviser-review-queue-title" className="adviser-dashboard-section-title">Manuscripts Requiring Review</h2>
          {data.manuscripts.length > 5 && <Link className="student-text-link" to="/adviser/reviews">View all</Link>}
        </div>
        {!data.manuscripts.length ? <Card><WorkspaceEmptyState title="No manuscripts awaiting review" description="You have no manuscripts requiring adviser review." /></Card> :
          <ul className="adviser-dashboard-queue">
            {reviewQueue.map(manuscript => <li key={manuscript.id}>
              <Link className="adviser-dashboard-review" to={"/adviser/reviews/" + manuscript.id}>
                <div className="adviser-dashboard-review-heading"><h3 title={manuscript.title}>{manuscript.title}</h3><span className={"status-badge status-" + manuscriptStatusTone(manuscript.status)}>{manuscriptStatusLabels[manuscript.status]}</span></div>
                <p className="adviser-dashboard-review-metadata">
                  <span>{manuscript.student_name}</span><span aria-hidden="true">·</span>
                  <span>Latest version v{manuscript.current_version}</span><span aria-hidden="true">·</span>
                  <span>Submitted {formatManuscriptDate(manuscript.submitted_at)}</span>
                </p>
              </Link>
            </li>)}
          </ul>}
      </section>
    </>}
  </WorkspacePage>;
}
