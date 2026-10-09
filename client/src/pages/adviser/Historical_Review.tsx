import { useCallback } from "react";
import { Link, useParams } from "react-router";
import { WorkspacePage, WorkspaceStatus } from "../../components/workspace/WorkspaceUI";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { ManuscriptPdf } from "../../components/student/ManuscriptPdf";
import { useManuscriptPdf } from "../../hooks/useManuscriptPdf";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getHistoricalAdviserReview, getHistoricalReviewPdf } from "../../services/adviserReviewService";
import { formatManuscriptDate } from "../../utils/studentManuscript";
import "../student/manuscript-detail.css";
import "./review-history.css";

export default function Historical_Review() {
  const { id } = useParams();
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getHistoricalAdviserReview(token, id ?? "", signal), [token, id]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const pdf = useManuscriptPdf(token, data?.id ?? 0, data?.file_name ?? "", data?.version_number ?? undefined, getHistoricalReviewPdf);
  return <WorkspacePage title="Historical Review" description="A read-only record of your submitted decision.">
    <Link className="student-text-link" to="/adviser/history">Back to Review History</Link>
    {isLoading ? <Card><LoadingState label="Loading historical review" /></Card> : error ? <Card><ErrorState description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && <Card>
      <div className="history-record-heading"><h2>{data.title || "Manuscript metadata unavailable"}</h2><WorkspaceStatus status={data.decision === "approved" ? "Approved" : "Revision requested"} /></div>
      <dl className="history-metadata"><div><dt>Research Members</dt><dd className="history-member-fallback">{data.student_name?.trim() ? <><span>Submitting student: {data.student_name.trim()}</span><span className="history-count">Full member list unavailable.</span></> : "Research members unavailable."}</dd></div><div><dt>Reviewed version</dt><dd>{data.version_number !== null ? "v" + data.version_number : "Not recorded"}</dd></div><div><dt>Review date</dt><dd>{formatManuscriptDate(data.review_date)}</dd></div></dl>
      <h3>Submitted feedback</h3><p className="history-feedback">{data.remarks?.trim() || "No comments were submitted with this decision."}</p>
      {data.revisions.length > 0 && <div><h3>Revision deadline</h3>{data.revisions.map(revision => <p key={revision.id}>{revision.due_date ? <time dateTime={revision.due_date}>{formatManuscriptDate(revision.due_date)}</time> : "No deadline assigned"} · {revision.status}</p>)}</div>}
      <h3>Reviewed version PDF</h3><p>{data.file_name || "No file recorded"}</p>
      <div className="manuscript-detail">{data.can_access_pdf && data.file_name ? <ManuscriptPdf fileName={data.file_name} pdf={pdf} previewLabel={"Reviewed version " + data.version_number + " PDF preview"} /> : <p className="history-count">This reviewed PDF is unavailable under current access permissions.</p>}</div>
    </Card>}
  </WorkspacePage>;
}
