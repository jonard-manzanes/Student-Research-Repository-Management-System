import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getStudentManuscripts } from "../../services/manuscriptService";
import type { ManuscriptListQuery } from "../../types/studentManuscript";
import { ManuscriptCard } from "../../components/student/ManuscriptCard";
import { StudentAdviserAction } from "../../components/student/StudentAdviser";
import "./my-manuscripts.css";
import { Link } from "react-router";
import { Button, LoadingState, ErrorState, Card } from "../../components/ui";
import {
  StudentEmptyState,
  StudentPage,
} from "../../components/student/StudentUI";

const tabs: { label: string; status: ManuscriptListQuery["status"] }[] = [
  { label: "All", status: "all" }, { label: "Drafts", status: "draft" },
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
  const [filtersOpen, setFiltersOpen] = useState(false);
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setQuery(current => current.search === searchInput.trim() ? current : {
        ...current, search: searchInput.trim(), page: 1,
      });
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);
  const load = useCallback((signal: AbortSignal) => getStudentManuscripts(token, query, signal), [token, query]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const manuscripts = data?.items ?? [];
  const hasFilters = Boolean(query.search || query.status !== "all");
  const clearFilters = () => {
    setSearchInput("");
    setQuery(current => ({ ...current, search: "", status: "all", page: 1 }));
  };
  return (
    <StudentPage
      title="My Manuscripts"
      description="Review your submissions, follow their status, and open the latest manuscript details."
      action={<>
        <StudentAdviserAction />
        <Link className="button button-primary" to="/student/submit">
          Submit a manuscript
        </Link>
      </>}
    >
      <div className="manuscript-controls">
        <form className="manuscript-search-controls" role="search" onSubmit={event => {
          event.preventDefault();
          setQuery(current => ({ ...current, search: searchInput.trim(), page: 1 }));
        }}>
          <div className="submit-field">
            <input id="manuscript-search" type="search" aria-label="Search by title" value={searchInput} maxLength={200}
              placeholder="Enter a manuscript title" onChange={event => setSearchInput(event.target.value)} />
          </div>
          <div className="manuscript-sort-filter-row">
          <div className="submit-field">
            <select id="manuscript-sort" aria-label="Sort manuscripts" value={query.sort} onChange={event => {
              const selected = sorts.find(sort => sort.value === event.target.value);
              if (selected) setQuery(current => ({ ...current, sort: selected.value, page: 1 }));
            }}>
              {sorts.map(sort => <option key={sort.value} value={sort.value}>{sort.label}</option>)}
            </select>
          </div>
          <Button className="manuscript-filter-toggle" type="button"
            aria-expanded={filtersOpen} aria-controls="manuscript-status-filters"
            onClick={() => setFiltersOpen(open => !open)}>
            Filter{query.status !== "all" && <span className="manuscript-filter-count" aria-label="1 active status filter"> (1)</span>}
          </Button>
          </div>
        </form>
      <div
        id="manuscript-status-filters"
        className={`student-filter-bar manuscript-status-filters${filtersOpen ? " manuscript-filters-open" : ""}`}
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
      </div>
      {isLoading ? <Card><LoadingState label="Loading your manuscripts" /></Card> : error ? <Card><ErrorState title="Unable to load your manuscripts" description={error} /><div className="student-page-actions"><Button onClick={refresh}>Try again</Button></div></Card> : data && (<>
      <div className="manuscript-results result-count-group">
      <p className="student-result-description" role="status">
        {data.pagination.total === 0 ? "No manuscripts found" : `${data.pagination.total} manuscript${data.pagination.total === 1 ? "" : "s"} found`}
      </p>
      <div className="student-record-list">
        {manuscripts.length === 0 ? (
          <Card>
            <StudentEmptyState title={hasFilters ? "No matching manuscripts" : "No manuscripts yet"}>
              {hasFilters ? "Try another title or status filter." : "Submit your first manuscript to follow its review progress here."}
            </StudentEmptyState>
            {hasFilters && <div className="student-page-actions"><Button onClick={clearFilters}>Clear filters</Button></div>}
          </Card>
        ) : (
          manuscripts.map((manuscript) => (
            <ManuscriptCard key={manuscript.id} manuscript={manuscript} />
          ))
        )}
      </div>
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
