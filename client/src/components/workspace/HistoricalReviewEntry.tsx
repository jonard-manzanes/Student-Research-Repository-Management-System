import { useCallback, useState } from "react";
import { Button, ErrorState, LoadingState } from "../ui";
import { ManuscriptPdf } from "../student/ManuscriptPdf";
import { useAuth } from "../../hooks/useAuth";
import { RevisionDeadlineExtension } from "./RevisionDeadlineExtension";
import { useStudentResource } from "../../hooks/useStudentResource";
import { useManuscriptPdf } from "../../hooks/useManuscriptPdf";
import { getHistoricalAdviserReview, getHistoricalReviewPdf } from "../../services/adviserReviewService";
import type { AdviserHistoryRecord } from "../../types/adviserReview";
import { formatManuscriptDate } from "../../utils/studentManuscript";
import "../../pages/student/manuscript-detail.css";

export function HistoricalReviewContent({ review }: { review: AdviserHistoryRecord }) {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getHistoricalAdviserReview(token, String(review.id), signal), [token, review.id]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const record = data ?? review;
  const pdf = useManuscriptPdf(token, record.id, record.file_name ?? "", record.version_number ?? undefined, getHistoricalReviewPdf);
  return <div className="history-entry-content">
    <h3>Submitted feedback</h3><p className="history-feedback">{record.remarks?.trim() || "No comments were submitted with this decision."}</p>
    <dl className="history-metadata"><div><dt>Research Members</dt><dd className="history-member-fallback">{record.student_name?.trim() ? <><span>Submitting student: {record.student_name.trim()}</span><span className="history-count">Full member list unavailable.</span></> : "Research members unavailable."}</dd></div>
      <div><dt>Reviewed version PDF</dt><dd>{record.file_name || "No file recorded"}</dd></div>
      <div><dt>Version uploaded</dt><dd>{formatManuscriptDate(record.version_created_at)}</dd></div>
    </dl>
    {isLoading ? <LoadingState label="Loading historical review information" /> : error ? <><ErrorState description={error} /><Button onClick={refresh}>Try again</Button></> : data && <>
      {data.activeRevision && data.manuscript_id && data.version_number && <RevisionDeadlineExtension key={data.activeRevision.id} manuscriptId={data.manuscript_id} currentVersion={data.version_number} role="adviser" revision={data.activeRevision} onExtended={() => refresh()} />}
      {data.revisions.length > 0 && <div><h3>Revision deadline</h3>{data.revisions.map(revision => <p key={revision.id}>{revision.due_date ? <time dateTime={revision.due_date}>{formatManuscriptDate(revision.due_date)}</time> : "No deadline assigned"} · {revision.status}</p>)}</div>}
      <div className="manuscript-detail">{data.can_access_pdf && data.file_name ? <ManuscriptPdf fileName={data.file_name} pdf={pdf} idPrefix={"historical-review-" + review.id + "-pdf"} previewLabel={data.version_number != null ? "Reviewed version " + data.version_number + " PDF preview" : "Reviewed PDF preview"} /> : <p className="history-count">This reviewed PDF is unavailable under current access permissions.</p>}</div>
    </>}
  </div>;
}

export function HistoricalReviewEntry({ review }: { review: AdviserHistoryRecord }) {
  const [expanded, setExpanded] = useState(false);
  return <details id={"historical-review-" + review.id} className="history-review-entry" onToggle={event => {
    if (event.target === event.currentTarget) setExpanded(event.currentTarget.open);
  }}>
    <summary className="history-timeline-entry">
      <span className="history-timeline-version">{review.version_number != null ? "v" + review.version_number : "Version unavailable"}</span>
      <span>{review.decision === "approved" ? "Approved" : "Revision requested"}</span>
      <span className="history-timeline-date">{formatManuscriptDate(review.review_date)}</span>
    </summary>
    {expanded && <HistoricalReviewContent review={review} />}
  </details>;
}
