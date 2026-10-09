import { useCallback, useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { WorkspaceEmptyState, WorkspacePage, WorkspaceStatus } from "../../components/workspace/WorkspaceUI";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getAdviserReviewHistory } from "../../services/adviserReviewService";
import type { AdviserHistoryQuery } from "../../types/adviserReview";
import { formatManuscriptDate } from "../../utils/studentManuscript";
import "./review-history.css";

export default function Review_History() {
  const { token } = useAuth();
  const [params, setParams] = useSearchParams();
  const query = useMemo<AdviserHistoryQuery>(() => ({ search: params.get("search") ?? "", decision: params.get("decision") === "approved" ? "approved" : params.get("decision") === "revision_required" ? "revision_required" : "all", sort: params.get("sort") === "oldest" ? "oldest" : "newest", page: Math.max(1, Number(params.get("page")) || 1), pageSize: 10 }), [params]);
  const load = useCallback((signal: AbortSignal) => getAdviserReviewHistory(token, query, signal), [token, query]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.set(key, value);
    if (key !== "page") next.delete("page");
    setParams(next, { replace: true });
  }
  const filtered = Boolean(query.search || query.decision !== "all");
  return <WorkspacePage title="Review History" description="Inspect your previous manuscript decisions and reviewed versions.">
    <Card><form className="history-controls" role="search" onSubmit={event => event.preventDefault()}>
      <div className="submit-field"><label htmlFor="history-search">Search title or student</label><input id="history-search" type="search" value={query.search} maxLength={200} onChange={event => update("search", event.target.value)} placeholder="Manuscript title or student name" /></div>
      <div className="submit-field"><label htmlFor="history-decision">Review decision</label><select id="history-decision" value={query.decision} onChange={event => update("decision", event.target.value)}><option value="all">All decisions</option><option value="approved">Approved</option><option value="revision_required">Revision Requested</option></select></div>
      <div className="submit-field"><label htmlFor="history-sort">Review date</label><select id="history-sort" value={query.sort} onChange={event => update("sort", event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></div>
    </form></Card>
    {isLoading ? <Card><LoadingState label="Loading your review history" /></Card> : error ? <Card><ErrorState description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && <>
      <p className="history-count" role="status">{data.pagination.total} review{data.pagination.total === 1 ? "" : "s"} found</p>
      {!data.items.length ? <Card><WorkspaceEmptyState title={filtered ? "No matching reviews" : "No review history yet"} description={filtered ? "Try another title, student or decision." : "Your completed adviser reviews will appear here."} action={filtered ? <Button onClick={() => setParams({})}>Clear filters</Button> : undefined} /></Card> : <div className="history-records">
        {data.items.map(review => <Link className="history-record-link" key={review.id} to={"/adviser/history/" + review.id} aria-label={"Open historical review: " + (review.title || "Manuscript metadata unavailable") + (review.version_number !== null ? ", version " + review.version_number : "")}>
          <Card><div className="history-record-heading"><h2>{review.title || "Manuscript metadata unavailable"}</h2><WorkspaceStatus status={review.decision === "approved" ? "Approved" : "Revision requested"} /></div>
            <dl className="history-metadata"><div><dt>Student</dt><dd>{review.student_name || "Student not recorded"}</dd></div><div><dt>Reviewed version</dt><dd>{review.version_number !== null ? "v" + review.version_number : "Not recorded"}</dd></div><div><dt>Review date</dt><dd>{formatManuscriptDate(review.review_date)}</dd></div></dl>
          </Card>
        </Link>)}
      </div>}
      {data.pagination.totalPages > 1 && <nav className="student-page-actions" aria-label="Review history pagination"><Button disabled={data.pagination.page === 1} onClick={() => update("page", String(data.pagination.page - 1))}>Previous</Button><span>Page {data.pagination.page} of {data.pagination.totalPages}</span><Button disabled={data.pagination.page === data.pagination.totalPages} onClick={() => update("page", String(data.pagination.page + 1))}>Next</Button></nav>}
    </>}
  </WorkspacePage>;
}
