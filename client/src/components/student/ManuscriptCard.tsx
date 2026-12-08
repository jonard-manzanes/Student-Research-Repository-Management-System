import { useCallback } from "react";
import { Link } from "react-router";
import { Button, Card } from "../ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getStudentManuscript } from "../../services/manuscriptService";
import type { StudentManuscript } from "../../types/studentManuscript";
import { formatManuscriptDate, manuscriptCardStatusLabels, manuscriptReviewStages, manuscriptStatusTone } from "../../utils/studentManuscript";
import { getCurrentRevision, isRevisionOverdue, isRevisionDueSoon } from "../../utils/manuscriptRevision";

export function RevisionDeadline({ manuscript }: { manuscript: StudentManuscript }) {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getStudentManuscript(token, String(manuscript.id), signal), [token, manuscript.id]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const role = manuscript.status === "department_head_revision_required" ? "department_head" : "adviser";
  const revision = getCurrentRevision(data?.revisions ?? [], role);
  if (isLoading) return <span className="manuscript-deadline" role="status">Loading deadline…</span>;
  if (error) return (
    <div className="manuscript-deadline-error">
      <span role="alert">Deadline unavailable.</span>
      <Button size="sm" onClick={refresh}>Retry revision details</Button>
    </div>
  );
  const dueDate = revision?.due_date;
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return null;
  const date = new Date(dueDate + "T00:00:00");
  // Reject dates that JavaScript normalizes, such as February 30.
  if (Number.isNaN(date.getTime()) || date.getFullYear() !== Number(dueDate.slice(0, 4)) ||
    date.getMonth() + 1 !== Number(dueDate.slice(5, 7)) || date.getDate() !== Number(dueDate.slice(8, 10))) return null;
  const overdue = isRevisionOverdue(dueDate);
  const dueSoon = isRevisionDueSoon(dueDate);
  const tone = overdue ? " manuscript-deadline-danger" : dueSoon ? " manuscript-deadline-warning" : "";
  const label = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date);
  return (
    <time className={"manuscript-deadline" + tone} dateTime={dueDate}
      aria-label={"Revision due " + label + (overdue ? ", overdue" : dueSoon ? ", due soon" : "")}>
      Due {label}
    </time>
  );
}

export function ManuscriptCard({ manuscript }: { manuscript: StudentManuscript }) {
  const detailsUrl = "/student/manuscripts/" + manuscript.id;
  const needsRevision = manuscript.status === "revision_required" || manuscript.status === "department_head_revision_required";
  return (
    <Card className="manuscript-card">
      <div className="student-record-heading">
        <div className="manuscript-card-title-group">
          <h2 className="manuscript-card-title">
            <Link className="manuscript-card-link" to={detailsUrl} aria-label={"Open manuscript: " + manuscript.title} title={manuscript.title}>
              <span className="manuscript-card-title-text">{manuscript.title}</span>
            </Link>
          </h2>
          <div className="manuscript-card-status">
            <span className={"status-badge status-" + manuscriptStatusTone(manuscript.status)}>{manuscriptCardStatusLabels[manuscript.status]}</span>
            {needsRevision && <RevisionDeadline manuscript={manuscript} />}
          </div>
        </div>
      </div>
      <dl className="manuscript-metadata">
        <div><dt>Review stage</dt><dd>{manuscriptReviewStages[manuscript.status]}</dd></div>
        <div><dt>Submitted</dt><dd>{formatManuscriptDate(manuscript.submitted_at)}</dd></div>
        <div><dt>Adviser</dt><dd>{manuscript.adviser_name || "Not assigned"}</dd></div>
      </dl>
      {(needsRevision || manuscript.permissions.canEditDraft) && <p className="manuscript-next-step">
        {manuscript.permissions.canEditDraft ? 'Continue your saved draft' : 'Open feedback to review the requested changes'}
        <span aria-hidden="true">&rarr;</span>
      </p>}
    </Card>
  );
}
