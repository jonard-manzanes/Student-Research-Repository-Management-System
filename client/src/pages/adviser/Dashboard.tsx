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
  const stats = data ? [
    { label: "Pending Reviews", value: data.summary.pendingReviews, helper: "Manuscripts awaiting your review" },
    { label: "Revision Requests", value: data.summary.revisionRequests, helper: "Active requests you issued" },
    { label: "Approved Manuscripts", value: data.summary.approvedManuscripts, helper: "Distinct manuscripts you have approved" },
    { label: "Assigned Students", value: data.summary.assignedStudents, helper: "Distinct student authors assigned to you" },
  ] : [];
  return <WorkspacePage title="Adviser dashboard" description="Keep track of pending reviews, revision requests, and assigned students.">
    {isLoading ? <Card><LoadingState label="Loading your adviser dashboard" /></Card> : error ?
      <Card><ErrorState title="Could not load adviser dashboard" description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && <>
      <div className="adviser-dashboard-stats">
        {stats.map(stat => <Card key={stat.label} className="role-card">
          <p className="adviser-dashboard-stat-label">{stat.label}</p>
          <strong className="adviser-dashboard-stat-value">{stat.value}</strong>
          <span className="role-summary-helper">{stat.helper}</span>
        </Card>)}
      </div>
      <Card className="role-card">
        <h2 className="adviser-dashboard-section-title">Manuscripts Requiring Review</h2>
        {!data.manuscripts.length ? <WorkspaceEmptyState title="No manuscripts awaiting review" description="You have no manuscripts requiring adviser review." /> :
          <ul className="adviser-dashboard-queue">
            {data.manuscripts.map(manuscript => <li key={manuscript.id}>
              <Link className="adviser-dashboard-review" to={"/adviser/reviews/" + manuscript.id}>
                <div className="adviser-dashboard-review-heading"><h3>{manuscript.title}</h3><span className={"status-badge status-" + manuscriptStatusTone(manuscript.status)}>{manuscriptStatusLabels[manuscript.status]}</span></div>
                <dl className="adviser-dashboard-review-metadata">
                  <div><dt>Student</dt><dd>{manuscript.student_name}</dd></div>
                  <div><dt>Latest version</dt><dd>v{manuscript.current_version}</dd></div>
                  <div><dt>{manuscript.review_date_kind === "uploaded" ? "Latest version uploaded" : "Submitted"}</dt><dd>{formatManuscriptDate(manuscript.review_date)}</dd></div>
                </dl>
              </Link>
            </li>)}
          </ul>}
      </Card>
    </>}
  </WorkspacePage>;
}
