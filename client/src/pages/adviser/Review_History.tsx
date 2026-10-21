import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import { WorkspaceEmptyState, WorkspacePage, WorkspaceStatus } from "../../components/workspace/WorkspaceUI";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getCompleteAdviserReviewHistory } from "../../services/adviserReviewService";
import type { AdviserHistoryQuery } from "../../types/adviserReview";
import { HistoricalReviewEntry } from "../../components/workspace/HistoricalReviewEntry";
import { groupAdviserHistory, selectAdviserHistoryGroups } from "../../utils/adviserHistory";
import "./review-history.css";

export default function Review_History() {
  const { token } = useAuth();
  const [params, setParams] = useSearchParams();
  const query = useMemo<AdviserHistoryQuery>(() => ({ search: params.get("search") ?? "", decision: params.get("decision") === "approved" ? "approved" : params.get("decision") === "revision_required" ? "revision_required" : "all", sort: params.get("sort") === "oldest" ? "oldest" : "newest", page: Math.max(1, Number(params.get("page")) || 1), pageSize: 10 }), [params]);
  const search = query.search;
  const load = useCallback((signal: AbortSignal) => getCompleteAdviserReviewHistory(token, search, signal), [token, search]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const result = selectAdviserHistoryGroups(groupAdviserHistory(data?.items ?? []), query);
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.set(key, value);
    if (key !== "page") next.delete("page");
    setParams(next, { replace: true });
  }
  const filtered = Boolean(query.search || query.decision !== "all");
  return <WorkspacePage title="Review History" description="Inspect your previous manuscript decisions and reviewed versions. Historical records are read-only.">
    <form className="history-controls" role="search" onSubmit={event => event.preventDefault()}>
      <div className="submit-field"><label htmlFor="history-search">Search title or student</label><input id="history-search" type="search" value={query.search} maxLength={200} onChange={event => update("search", event.target.value)} placeholder="Manuscript title or student name" /></div>
      <div className="submit-field"><label htmlFor="history-decision">Review decision</label><select id="history-decision" value={query.decision} onChange={event => update("decision", event.target.value)} aria-describedby="history-filter-help"><option value="all">All decisions</option><option value="approved">Approved</option><option value="revision_required">Revision Requested</option></select></div>
      <div className="submit-field"><label htmlFor="history-sort">Latest review date</label><select id="history-sort" value={query.sort} onChange={event => update("sort", event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></div>
    </form>
    <p id="history-filter-help" className="history-count history-filter-help">Decision filters match any review in a manuscript; timelines show all its decisions.</p>
    {isLoading ? <Card><LoadingState label="Loading your review history" /></Card> : error ? <Card><ErrorState description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && <>
      <div className="result-count-group">
<p className="history-count" role="status">{result.total} manuscript{result.total === 1 ? "" : "s"} · {result.reviewCount} review decision{result.reviewCount === 1 ? "" : "s"}</p>
      {!result.groups.length ? <Card><WorkspaceEmptyState title={filtered ? "No matching reviews" : "No review history yet"} description={filtered ? "Try another title, student or decision." : "Your completed adviser reviews will appear here."} action={filtered ? <Button onClick={() => setParams({})}>Clear filters</Button> : undefined} /></Card> : <div className="history-records">
        {result.groups.map(group => <Card key={group.key}>
          <div className="history-record-heading"><h2>{group.title || "Manuscript metadata unavailable"}</h2><WorkspaceStatus status={group.reviews[0].decision === "approved" ? "Approved" : "Revision requested"} /></div>
          <details className="history-group-timeline"><summary className="history-group-count">{group.reviews.length} review decision{group.reviews.length === 1 ? "" : "s"}</summary>
            <ol className="history-timeline" aria-label="Review timeline, newest first">{group.reviews.map(review => <li key={review.id}>
              <HistoricalReviewEntry review={review} />
            </li>)}</ol>
          </details>
        </Card>)}
      </div>}
      </div>
{result.totalPages > 1 && <nav className="student-page-actions" aria-label="Review history pagination"><Button disabled={result.page === 1} onClick={() => update("page", String(result.page - 1))}>Previous</Button><span>Page {result.page} of {result.totalPages}</span><Button disabled={result.page === result.totalPages} onClick={() => update("page", String(result.page + 1))}>Next</Button></nav>}
    </>}
  </WorkspacePage>;
}
