import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { StudentEmptyState, StudentPage } from "../../components/student/StudentUI";
import { StudentResearchCard } from "../../components/student/StudentResearchCard";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getStudentRepository } from "../../services/studentRepositoryService";
import type { StudentResearchFilters } from "../../types/studentResearch";
import { studentResearchFilterFields } from "../../utils/studentResearch";
import "./research-repository.css";

export default function Research_Repository({ repositoryPath = "/student/repository" }: { repositoryPath?: string }) {
  const [params, setParams] = useSearchParams();
  const { token } = useAuth();
  const apiQuery = useMemo(() => ({ search: params.get("q") ?? "", program: params.get("program") ?? "", department: params.get("department") ?? "", year: params.get("year") ?? "", domain: "", access: "", page: Math.max(1, Math.floor(Number(params.get("page")) || 1)), pageSize: 20 }), [params]);
  const load = useCallback((signal: AbortSignal) => getStudentRepository(token, apiQuery, signal), [token, apiQuery]);
  const { data, isLoading, error, refresh } = useStudentResource(load);
  const query = params.get("q") ?? "";
  const filters: StudentResearchFilters = {
    program: params.get("program") ?? "", department: params.get("department") ?? "",
    year: params.get("year") ?? "", domain: "", access: "",
  };
  const hasFilters = studentResearchFilterFields.some(({ key }) => Boolean(filters[key]));
  const [advancedOpen, setAdvancedOpen] = useState(hasFilters);
  const records = data?.items ?? [];
  function update(key: "q" | keyof StudentResearchFilters, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("domain");
    next.delete("access");
    next.delete("page");
    setParams(next, { replace: true });
  }
  function clearSearch() {
    const next = new URLSearchParams(params);
    next.delete("q");
    studentResearchFilterFields.forEach(({ key }) => next.delete(key));
    next.delete("domain");
    next.delete("access");
    next.delete("page");
    setParams(next, { replace: true });
  }
  return (
    <StudentPage title="Research Repository" description="Explore approved and archived research across departments. Public visitors can view metadata and abstracts; PDFs require institutional sign-in."
      action={<form className="student-repository-header-search" role="search" onSubmit={event => event.preventDefault()}>
          <div className="student-search-row">
            <div className="submit-field">
              <label className="sr-only" htmlFor="student-repository-search">Search repository</label>
              <input id="student-repository-search" type="search" value={query} maxLength={200}
                placeholder="Search by title, keyword, author, program, or department" onChange={event => update("q", event.target.value)} />
            </div>
            <Button variant="primary" type="button" aria-expanded={advancedOpen} aria-controls="student-repository-filters"
              onClick={() => setAdvancedOpen(open => !open)}>
              Filters{hasFilters ? " (applied)" : ""}
            </Button>
          </div>
        </form>}>
      <div className="student-repository-search-panel">
          <fieldset id="student-repository-filters" className="student-research-filters" hidden={!advancedOpen}>
            <legend className="sr-only">Advanced search filters</legend>
            {studentResearchFilterFields.map(({ key, label: fieldLabel, allLabel }) => {
              const label = key === "year" ? "Research year" : fieldLabel;
              const options = data?.filters[key] ?? [];
              return (
                <div className="submit-field" key={key}>
                  <label htmlFor={"student-repository-" + key}>{label}</label>
                  <select id={"student-repository-" + key} value={filters[key]} disabled={options.length === 0}
                    aria-describedby={options.length === 0 ? "student-repository-" + key + "-note" : undefined}
                    onChange={event => update(key, event.target.value)}>
                    <option value="">{allLabel}</option>
                    {options.map(value => <option key={value} value={value}>{value}</option>)}
                  </select>
                  {options.length === 0 && <p id={"student-repository-" + key + "-note"} className="student-research-filter-note">No {label.toLowerCase()} data available.</p>}
                </div>
              );
            })}
          </fieldset>
        {(query || hasFilters) && <div className="student-research-search-summary">
          <Button variant="quiet" type="button" onClick={clearSearch}>Clear search &amp; filters</Button>
        </div>}
      </div>
      {isLoading ? <Card><LoadingState label="Loading research repository" /></Card> : error ? <Card><ErrorState description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && <>
      <div className="result-count-group">
<p className="student-result-description" role="status">{data.pagination.total} research record{data.pagination.total === 1 ? "" : "s"} found</p>
      {records.length === 0 ? <Card>
        <StudentEmptyState title="No research found">{query || hasFilters ? "Try another search or clear a filter to browse more research." : "Approved and archived research will appear here when the required reviews are complete."}</StudentEmptyState>
        {(query || hasFilters) && <Button onClick={clearSearch}>Clear search &amp; filters</Button>}
      </Card> : <div className="student-research-grid">
        {records.map(record => <StudentResearchCard key={record.id} record={record} compact detailsTo={repositoryPath + "/" + record.id} />)}
      </div>}
      </div>
{data.pagination.totalPages > 1 && <nav className="student-page-actions" aria-label="Repository pagination">
        <Button disabled={data.pagination.page === 1} onClick={() => { const next = new URLSearchParams(params); next.set("page", String(data.pagination.page - 1)); setParams(next); }}>Previous</Button>
        <span>Page {data.pagination.page} of {data.pagination.totalPages}</span>
        <Button disabled={data.pagination.page === data.pagination.totalPages} onClick={() => { const next = new URLSearchParams(params); next.set("page", String(data.pagination.page + 1)); setParams(next); }}>Next</Button>
      </nav>}
      </>}
    </StudentPage>
  );
}
