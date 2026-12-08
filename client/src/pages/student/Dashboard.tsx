import { Upload } from 'lucide-react';
import { Link } from "react-router";
import { useCallback } from "react";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getStudentDashboard } from "../../services/manuscriptService";
import { AdviserLoginNotice } from '../../components/student/StudentAdviser';
import { getRevisionDeadline } from "../../utils/manuscriptDetail";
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
  const requiredActions = [...(data?.requiredActions ?? [])].sort((left, right) =>
    Number(right.status !== 'draft') - Number(left.status !== 'draft') ||
    (left.due_date || '9999-12-31').localeCompare(right.due_date || '9999-12-31'));
  const today = new Date();
  const overview = data ? [
    { label: "Total manuscripts", value: data.summary.total, helper: `${data.summary.submitted} submitted · ${data.summary.drafts} drafts` },
    { label: "Pending reviews", value: data.summary.pendingReviews, helper: "Awaiting adviser or department review." },
    { label: "Requiring revision", value: data.summary.requiringRevision, helper: "Manuscripts with requested changes." },
    { label: "Approved manuscripts", value: data.summary.approved, helper: `${data.summary.archived} archived manuscripts` },
  ] : [];
  return (
    <StudentPage title="Dashboard" description="Track your research progress and the actions that need your attention."
      action={<Link className="button button-primary" to="/student/submit"><Upload size={16} aria-hidden="true" />Submit Manuscript</Link>}>
      <AdviserLoginNotice />
      {isLoading ? <Card><LoadingState label="Loading your manuscript dashboard" /></Card> : error ? (
        <Card><ErrorState description={error} /><Button onClick={refresh}>Try again</Button></Card>
      ) : data && (<>
      <div className="student-summary-grid">
        {overview.map((item) => (
          <Card key={item.label} className={item.label === "Requiring revision" && item.value > 0 ? "student-summary-attention" : ""}>
            <p className="student-summary-label">{item.label}</p>
            <strong className="student-summary-value">{item.value}</strong>

          </Card>
        ))}
      </div>
      <div className="student-dashboard-grid">
        <StudentSection
          title="Required actions"
          description="Review the next steps for your manuscript."

        >
          {data.requiredActions.length === 0 && <StudentEmptyState title="No required actions">You have no drafts or manuscripts requiring revision.</StudentEmptyState>}
          <ul className="student-list">
            {requiredActions.map((action) => {
              const deadline = action.due_date ? getRevisionDeadline(action.due_date, today) : null;
              return (
              <li key={action.id}>
                <Link className="student-action-row" to={action.permissions.canEditDraft ? `/student/submit?draft=${action.id}` : `/student/manuscripts/${action.id}${action.status === "draft" ? "" : "#revision-requests"}`}>
                  <strong>{action.title}</strong>
                  <div className="student-action-context">
                    <span>{manuscriptStatusLabels[action.status]}</span>
                    {deadline && <time className={"student-action-deadline deadline-" + deadline.tone} dateTime={deadline.date}>{deadline.label} &middot; {deadline.remaining}</time>}
                  </div>
                  {action.remarks && <p>{action.remarks}</p>}
                  <span className="student-action-next">{action.permissions.canEditDraft ? 'Continue your draft' : action.status === 'draft' ? 'View manuscript' : 'Review requested changes'} <span aria-hidden="true">&rarr;</span></span>
                </Link>
              </li>
            ); })}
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
                  <p className="student-update-date">{formatManuscriptDate(item.created_at)}</p>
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
