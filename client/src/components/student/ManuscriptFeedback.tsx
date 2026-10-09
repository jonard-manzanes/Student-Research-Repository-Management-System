import { useState } from "react";
import { StudentEmptyState } from "./StudentUI";
import type { StudentManuscriptDetail } from "../../types/studentManuscript";
import { getManuscriptFeedback, getRevisionDeadline } from "../../utils/manuscriptDetail";
import { formatManuscriptDate } from "../../utils/studentManuscript";

export function ManuscriptFeedback({ manuscript, today = new Date(), headerRevisionId }: { manuscript: StudentManuscriptDetail; today?: Date; headerRevisionId?: number }) {
  const [filter, setFilter] = useState<"all" | "revisions" | "reviews">("all");
  const allEntries = getManuscriptFeedback(manuscript);
  const entries = allEntries.filter(entry => filter === "all" || (filter === "revisions" ? Boolean(entry.revision) : Boolean(entry.review)));
  if (!allEntries.length) return <StudentEmptyState title="No feedback yet">Review decisions and revision requests will appear here when recorded.</StudentEmptyState>;
  return <>
    <div className="student-filter-bar manuscript-feedback-filters" role="group" aria-label="Feedback filters">
      <button className={"student-filter-button " + (filter === "all" ? "student-filter-selected" : "")} type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All feedback</button>
      <button className={"student-filter-button " + (filter === "revisions" ? "student-filter-selected" : "")} type="button" aria-pressed={filter === "revisions"} onClick={() => setFilter("revisions")}>Revision requests</button>
      <button className={"student-filter-button " + (filter === "reviews" ? "student-filter-selected" : "")} type="button" aria-pressed={filter === "reviews"} onClick={() => setFilter("reviews")}>Review decisions</button>
    </div>
    <p className="manuscript-detail-note" role="status">{entries.length} {entries.length === 1 ? "record" : "records"}</p>
    {!entries.length ? <StudentEmptyState title="No matching feedback">There are no recorded {filter === "revisions" ? "revision requests" : "review decisions"} for this manuscript.</StudentEmptyState> : <ul className="manuscript-feedback-list">
    {entries.map(({ key, review, revision }) => {
      const role = review?.reviewer_role || revision?.reviewer_role;
      const remarks = review?.remarks ?? revision?.remarks;
      const date = review?.reviewed_at || review?.created_at || revision?.created_at || null;
      const deadline = revision ? getRevisionDeadline(revision.due_date, today) : null;
      const revisionStatus = revision && (revision.status === "pending" || revision.status === "overdue") && deadline?.tone === "danger" ? "overdue" : revision?.status;
      let tone = "draft";
      if (revision) tone = revision.status === "resolved" ? "approved" : revision.status === "submitted" ? "in-review" : "needs-attention";
      else if (review?.decision === "approved") tone = "approved";
      else if (review?.decision === "rejected") tone = "needs-attention";
      return <li key={key}>
        <article>
          <div className="manuscript-detail-row">
            <h3>{review?.reviewer_name || (revision ? "Revision request" : "Review decision")}</h3>
            <span className={"status-badge status-" + tone}>
              {revision ? "Revision " + revisionStatus : (review?.decision || "Review").replaceAll("_", " ")}
            </span>
          </div>
          <p className="manuscript-detail-note">{role === "adviser" ? "Adviser" : "Department head"} · {review ? "Version " + review.version_number : "Version not recorded"} · {formatManuscriptDate(date)}</p>
          <p className="manuscript-feedback-remarks">{remarks?.trim() || "No remarks provided."}</p>
          {deadline && revision?.id !== headerRevisionId && <p className={"manuscript-detail-note manuscript-deadline-" + (revision && (revision.status === "pending" || revision.status === "overdue") ? deadline.tone : "normal")}>
            <time dateTime={deadline.date}>{deadline.label}</time>
            {revision && (revision.status === "pending" || revision.status === "overdue") && " · " + deadline.remaining}
          </p>}
        </article>
      </li>;
    })}
  </ul>}
  </>;
}
