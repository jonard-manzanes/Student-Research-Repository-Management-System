import { BookOpen } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { PublicPageHeader, PublicPagination } from "../../components/public/RepositoryUI";
import { ResearchResultList } from "../../components/public/ResearchResultItem";
import { usePublicRepository } from "../../contexts/PublicRepositoryContext";
import type { PublicResearchSort } from "../../types/publicResearch";
import { clampPage, pageCount, pageSlice, resultSummary } from "../../utils/publicResearch";

const sortOptions: { value: PublicResearchSort; label: string }[] = [
  { value: "newest", label: "Newest research" },
  { value: "oldest", label: "Oldest research" },
  { value: "recent", label: "Recently added" },
  { value: "title", label: "Title A–Z" },
];

export default function ExploreResearchPage() {
  const { getPublicFilterOptions, searchPublicResearch } = usePublicRepository();
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const department = params.get("department") ?? "";
  const year = params.get("year") ?? "";
  const sort = (params.get("sort") ?? "newest") as PublicResearchSort;
  const options = getPublicFilterOptions();
  const results = searchPublicResearch({ q: query, department, year, sort });
  const pages = pageCount(results.length);
  const page = clampPage(params.get("page"), pages);
  const filtered = Boolean(query || department || year);

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    next.delete("page");
    setParams(next, { replace: true });
  }
  function changePage(value: number) {
    const next = new URLSearchParams(params);
    next.set("page", String(value));
    setParams(next);
    document.getElementById("browse-results")?.scrollIntoView({ block: "start" });
  }

  return <div className="public-container public-page">
    <PublicPageHeader title="Browse Research" description="Explore research manuscripts across academic departments and disciplines." />
    <form className="public-toolbar" role="search" onSubmit={event => event.preventDefault()}>
      <div className="public-field public-field-search">
        <label htmlFor="browse-query">Search</label>
        <input id="browse-query" type="search" placeholder="Title, author, keyword, or topic" value={query} onChange={event => update("q", event.target.value)} />
      </div>
      <div className="public-field">
        <label htmlFor="browse-department">Department</label>
        <select id="browse-department" value={department} onChange={event => update("department", event.target.value)}>
          <option value="">All departments</option>
          {options.departments.map(value => <option key={value}>{value}</option>)}
        </select>
      </div>
      <div className="public-field">
        <label htmlFor="browse-year">Academic year</label>
        <select id="browse-year" value={year} onChange={event => update("year", event.target.value)}>
          <option value="">All years</option>
          {options.years.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </div>
      <div className="public-field">
        <label htmlFor="browse-sort">Sort by</label>
        <select id="browse-sort" value={sort} onChange={event => update("sort", event.target.value)}>
          {sortOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </div>
    </form>

    <div id="browse-results" className="public-results-bar">
      <p role="status">{resultSummary(page, results.length)}</p>
      {filtered && <button type="button" className="public-link-button" onClick={() => setParams(sort !== "newest" ? { sort } : {})}>Clear search and filters</button>}
    </div>
    {results.length
      ? <ResearchResultList headingLevel={2} label="Research results" records={pageSlice(results, page)} />
      : <div className="public-empty public-empty-centered"><BookOpen className="public-empty-icon" size={36} strokeWidth={1.5} aria-hidden="true" />
        <h2>No research found</h2>
        <p>Try fewer or broader terms, clear a filter, or use <Link to="/search">Advanced Search</Link> to search specific fields.</p>
      </div>}
    <PublicPagination page={page} pages={pages} onPage={changePage} />
  </div>;
}
