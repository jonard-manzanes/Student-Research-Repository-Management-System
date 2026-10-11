import type { HeadManuscriptDetail } from "../../types/headWorkspace";
import { getManuscriptFeedback, getRevisionDeadline } from "../../utils/manuscriptDetail";
import { formatManuscriptDate } from "../../utils/studentManuscript";

export function HeadReviewHistory({ manuscript }: { manuscript: HeadManuscriptDetail }) {
  // The existing helper merges matching decisions/requests and sorts newest first.
  const entries = getManuscriptFeedback(manuscript);
  if (!entries.length) return <p className="head-detail-empty">No reviews or revision requests recorded.</p>;
  return <ul className="head-review-history">{entries.map(({ key, review, revision }) => {
    const role = review?.reviewer_role ?? revision?.reviewer_role;
    const reviewer = review?.reviewer_name || revision?.reviewer_name;
    const decision = review?.decision ?? (revision ? "revision_required" : "pending");
    const date = review?.reviewed_at || review?.created_at || revision?.created_at || null;
    const feedback = review?.remarks ?? revision?.remarks;
    const version = review?.version_number ?? manuscript.versions.find(item => item.id === revision?.manuscript_version_id)?.version_number;
    const deadline = revision ? getRevisionDeadline(revision.due_date) : null;
    const tone = decision === "approved" ? "approved" : decision === "revision_required" || decision === "rejected" ? "needs-attention" : "draft";
    return <li key={key}>
      <details className="head-review-accordion">
        <summary>
          <span className="head-history-heading"><span className="head-history-stage">{role === "adviser" ? "Adviser Review" : "Department Head Review"}</span><span className={"status-badge status-" + tone}>{decision.replaceAll("_", " ")}</span></span>
          <span className="head-detail-meta">{version !== undefined ? "Version " + version : "Version not recorded"} / {formatManuscriptDate(date)}</span>
        </summary>
        <div className="head-history-details">
          <p className="head-history-reviewer">{reviewer || "Reviewer not recorded"}</p>
          <p className="head-history-feedback">{feedback?.trim() ? feedback : "No feedback recorded."}</p>
          {revision && <>
            <p className="head-detail-meta">{deadline ? deadline.label : "Revision deadline not recorded"}</p>
            <p className="head-detail-meta">Revision {revision.status}</p>
          </>}
        </div>
      </details>
    </li>;
  })}</ul>;
}
