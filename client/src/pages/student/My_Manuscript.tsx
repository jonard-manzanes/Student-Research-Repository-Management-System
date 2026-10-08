import { useCallback, useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getStudentManuscripts } from "../../services/manuscriptService";
import type { ManuscriptListQuery } from "../../types/studentManuscript";
import { formatManuscriptDate, manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";
import { Link } from "react-router";
import { Button, LoadingState, ErrorState, Card } from "../../components/ui";
import {
  StudentEmptyState,
  StudentPage,
} from "../../components/student/StudentUI";

const tabs: { label: string; status: ManuscriptListQuery["status"] }[] = [
  { label: "All manuscripts", status: "all" }, { label: "Drafts", status: "draft" },
  { label: "In review", status: "review" }, { label: "For revision", status: "revision" },
  { label: "Approved", status: "approved" }, { label: "Archived", status: "archived" },
  { label: "Rejected", status: "rejected" },
];
const sorts: { label: string; value: ManuscriptListQuery["sort"] }[] = [
 { label: "Recently updated", value: "updated" }, { label: "Newest first", value: "newest" },
 { label: "Oldest first", value: "oldest" }, { label: "Title A–Z", value: "title" },
];

export default function My_Manuscript() {
  const { token } = useAuth();
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState<ManuscriptListQuery>({ search: "", status: "all", sort: "updated", page: 1, pageSize: 10 });
  const load = useCallback((signal: AbortSignal) => getStudentManuscripts(token, query, signal), [token, query]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const manuscripts = data?.items ?? [];
  return (
    <StudentPage
      title="My Manuscripts"
      description="Review your submissions, follow their status, and open the latest manuscript details."
      action={
        <Link className="button button-primary" to="/student/submit">
          Submit a manuscript
        </Link>
      }
    >
      <Card><form className="student-search-row" onSubmit={event => { event.preventDefault(); setQuery(current => ({ ...current, search: searchInput.trim(), page: 1 })); }}>
        <div className="submit-field"><label htmlFor="manuscript-search">Search by title</label><input id="manuscript-search" value={searchInput} maxLength={200} placeholder="Enter a manuscript title" onChange={event => setSearchInput(event.target.value)} /></div>
        <Button type="submit">Search</Button>
        <div className="submit-field"><label htmlFor="manuscript-sort">Sort manuscripts</label><select id="manuscript-sort" value={query.sort} onChange={event => { const selected = sorts.find(sort => sort.value === event.target.value); if (selected) setQuery(current => ({ ...current, sort: selected.value, page: 1 })); }}>{sorts.map(sort => <option key={sort.value} value={sort.value}>{sort.label}</option>)}</select></div>
      </form></Card>
      <div
        className="student-filter-bar"
        role="group"
        aria-label="Manuscript status filters"
      >
        {tabs.map((tab) => (
          <button
            key={tab.status}
            className={`student-filter-button ${query.status === tab.status ? "student-filter-selected" : ""}`}
            aria-pressed={query.status === tab.status}
            type="button"
            onClick={() => setQuery(current => ({ ...current, status: tab.status, page: 1 }))}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {isLoading ? <Card><LoadingState label="Loading your manuscripts" /></Card> : error ? <Card><ErrorState description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && (<>
      <p className="student-result-description" role="status">
        {data.pagination.total} manuscripts match your filters
      </p>
      <div className="student-record-list">
        {manuscripts.length === 0 ? (
          <Card>
            <StudentEmptyState title="No manuscripts found">
              Try another title or status filter, or submit your first manuscript.
            </StudentEmptyState>
          </Card>
        ) : (
          manuscripts.map((manuscript) => (
            <Card key={manuscript.id}>
              <div className="student-record-heading">
                <div>
                  <h2>{manuscript.title}</h2>
                  <p>Latest version: v{manuscript.current_version}</p>
                </div>
                <span className={`status-badge status-${manuscriptStatusTone(manuscript.status)}`}>{manuscriptStatusLabels[manuscript.status]}</span>
              </div>
              <dl className="student-profile-details mt-4">
                <div><dt>Submitted</dt><dd>{formatManuscriptDate(manuscript.submitted_at)}</dd></div>
                <div><dt>Last updated</dt><dd>{formatManuscriptDate(manuscript.updated_at)}</dd></div>
                <div><dt>Adviser</dt><dd>{manuscript.adviser_name || "Not assigned"}</dd></div>
                <div><dt>Department</dt><dd>{manuscript.department_name || "Not set"}</dd></div>
              </dl>
              <div className="student-card-actions">
                <Link
                  className="button button-primary"
                  to={`/student/manuscripts/${manuscript.id}`}
                >
                  Open details
                </Link>
                {manuscript.permissions.canEditDraft && <Link className="button button-secondary" to={`/student/submit?draft=${manuscript.id}`}>Edit and submit draft</Link>}
                {["revision_required", "department_head_revision_required"].includes(manuscript.status) && <Link className="button button-secondary" to={`/student/manuscripts/${manuscript.id}#revision-requests`}>View requested changes</Link>}
                {manuscript.file_name && <Link className="button button-secondary" to={`/student/manuscripts/${manuscript.id}#version-history`}>Version history</Link>}
              </div>
            </Card>
          ))
        )}
      </div>
      {data.pagination.totalPages > 1 && <nav className="student-page-actions" aria-label="Manuscript pagination">
        <Button disabled={data.pagination.page === 1} onClick={() => setQuery(current => ({ ...current, page: data.pagination.page - 1 }))}>Previous</Button>
        <span>Page {data.pagination.page} of {data.pagination.totalPages}</span>
        <Button disabled={data.pagination.page >= data.pagination.totalPages} onClick={() => setQuery(current => ({ ...current, page: data.pagination.page + 1 }))}>Next</Button>
      </nav>}
      </>)}
    </StudentPage>
  );
}
