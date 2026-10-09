import { Link } from "react-router";
import { useCallback } from "react";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getStudentDashboard } from "../../services/manuscriptService";
import { formatManuscriptDate, manuscriptStatusLabels } from "../../utils/studentManuscript";
import { Button, ErrorState, LoadingState, Card } from "../../components/ui";
import {
  StudentEmptyState,
  StudentPage,
  StudentSection,
} from "../../components/student/StudentUI";

export default function StudentDashboard() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getStudentDashboard(token, signal), [token]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const actionsWithDueDates = data?.requiredActions.filter((action) => action.due_date) ?? [];
  const overview = data ? [
    { label: "Total manuscripts", value: data.summary.total, helper: `${data.summary.submitted} submitted · ${data.summary.drafts} drafts` },
    { label: "Pending reviews", value: data.summary.pendingReviews, helper: "Awaiting adviser or department review." },
    { label: "Requiring revision", value: data.summary.requiringRevision, helper: "Manuscripts with requested changes." },
    { label: "Approved manuscripts", value: data.summary.approved, helper: `${data.summary.archived} archived manuscripts` },
  ] : [];
  return (
    <StudentPage
      title="My Dashboard"
      description="Track your manuscript progress, review required actions, and follow recent updates."
      action={
        <Link className="button button-primary" to="/student/submit">
          Submit a manuscript
        </Link>
      }
    >
      {isLoading ? <Card><LoadingState label="Loading your manuscript dashboard" /></Card> : error ? (
        <Card><ErrorState description={error} /><Button onClick={refresh}>Try again</Button></Card>
      ) : data && (<>
      <div className="student-summary-grid">
        {overview.map((item) => (
          <Card key={item.label}>
            <p className="student-summary-label">{item.label}</p>
            <strong className="student-summary-value">{item.value}</strong>
            <p className="student-summary-helper">{item.helper}</p>
          </Card>
        ))}
      </div>
      <div className="student-dashboard-grid">
        <StudentSection
          title="Required actions"
          description="Review the next steps for your manuscript."
          action={data.requiredActions.length > 0 ? (
            <div className="student-dashboard-due-dates">
              <strong>Due Date</strong>
              {actionsWithDueDates.length === 0 ? <span>Not yet recorded</span> : (
                actionsWithDueDates.map((action) => (
                  <span key={action.id}>
                    {actionsWithDueDates.length > 1 && `${action.title}: `}
                    <time dateTime={action.due_date ?? undefined}>{formatManuscriptDate(action.due_date)}</time>
                  </span>
                ))
              )}
            </div>
          ) : undefined}
        >
          {data.requiredActions.length === 0 && <StudentEmptyState title="No required actions">You have no drafts or manuscripts requiring revision.</StudentEmptyState>}
          <ul className="student-list">
            {data.requiredActions.map((action) => (
              <li key={action.id}>
                <Link className="student-action-row" to={action.permissions.canEditDraft ? `/student/submit?draft=${action.id}` : `/student/manuscripts/${action.id}${action.status === "draft" ? "" : "#revision-requests"}`}>
                  <strong>{action.title}</strong>
                  <p>{manuscriptStatusLabels[action.status]}</p>
                  {action.remarks && <p>{action.remarks}</p>}
                </Link>
              </li>
            ))}
          </ul>
        </StudentSection>
        <StudentSection
          title="Recent updates"
          description="The latest updates from your manuscript workflow."
        >
          {data.updates.length === 0 && <StudentEmptyState title="No updates yet">Your recorded submission and review activity will appear here.</StudentEmptyState>}
          <ul className="student-list">
            {data.updates.slice(0, 3).map((item) => (
              <li key={item.event_id}>
                <div className="student-list-row">
                  <h3>{item.manuscript_id ? <Link to={`/student/manuscripts/${item.manuscript_id}`}>{item.title}</Link> : item.title}</h3>
                  <p>{item.description}</p>
                  <p>{formatManuscriptDate(item.created_at)}</p>
                </div>
              </li>
            ))}
          </ul>
        </StudentSection>
      </div>

      </>)}
    </StudentPage>
  );
}
