import { StudentEmptyState } from "./StudentUI";
import type { StudentManuscriptDetail } from "../../types/studentManuscript";
import { getManuscriptFeedback, getRevisionDeadline } from "../../utils/manuscriptDetail";
import { formatManuscriptDate } from "../../utils/studentManuscript";

export function ManuscriptFeedback({ manuscript, today = new Date(), excludeRevisionId }: { manuscript: StudentManuscriptDetail; today?: Date; excludeRevisionId?: number }) {
  const allEntries = getManuscriptFeedback(manuscript);
  const latestRevisionId = allEntries.filter(entry => entry.revision?.id !== excludeRevisionId || excludeRevisionId === undefined).find(entry => entry.revision)?.revision?.id;
  const entries = allEntries.filter(entry => (entry.revision || entry.review?.decision === "revision_required" || entry.review?.decision === "rejected") && (entry.revision?.id !== excludeRevisionId || excludeRevisionId === undefined));
  if (!entries.length) return <StudentEmptyState title="No revision requests">Revision requests and rejection feedback will appear here.</StudentEmptyState>;
  return <>
    {!manuscript.revisions.length && <p className="manuscript-detail-note">No revision requests. Recorded review feedback is shown below.</p>}
    <div className="result-count-group">
<p className="manuscript-detail-note" role="status">{entries.length} {entries.length === 1 ? "record" : "records"}</p>
    <ul className="manuscript-feedback-list">
    {entries.map(({ key, review, revision }) => {
      const role = review?.reviewer_role || revision?.reviewer_role;
      const remarks = review?.remarks ?? revision?.remarks;
      const date = review?.reviewed_at || review?.created_at || revision?.created_at || null;
      const deadline = revision ? getRevisionDeadline(revision.due_date, today) : null;
      const revisionStatus = revision && (revision.status === "pending" || revision.status === "overdue") && deadline?.tone === "danger" ? "overdue" : revision?.status;
      return <li key={key}>
        <article>
          {revision?.id === latestRevisionId && <p className="manuscript-feedback-label">Latest revision request</p>}
          <div className="manuscript-detail-row">
            <h3>{review?.reviewer_name || (revision ? (role === "adviser" ? "Adviser revision request" : "Department head revision request") : "Review decision")}</h3>
            <span className="manuscript-feedback-status">
              {revision ? "Revision " + revisionStatus : (review?.decision || "Review").replaceAll("_", " ")}
            </span>
          </div>
          <p className="manuscript-detail-note">{role === "adviser" ? "Adviser" : "Department head"} · {review ? "Version " + review.version_number : "Version not recorded"} · {revision ? "Requested " + formatManuscriptDate(revision.created_at) : "Reviewed " + formatManuscriptDate(date)}</p>
          <p className="manuscript-feedback-remarks">{remarks?.trim() || "No remarks provided."}</p>
          {revision && !deadline && <p className="manuscript-detail-note">Deadline not recorded.</p>}
          {deadline && <p className={"manuscript-detail-note manuscript-deadline-" + (revision && (revision.status === "pending" || revision.status === "overdue") ? deadline.tone : "normal")}>
            <time dateTime={deadline.date}>{deadline.label}</time>
            {revision && (revision.status === "pending" || revision.status === "overdue") && " · " + deadline.remaining}
          </p>}
        </article>
      </li>;
    })}
  </ul>
</div>
  </>;
}
