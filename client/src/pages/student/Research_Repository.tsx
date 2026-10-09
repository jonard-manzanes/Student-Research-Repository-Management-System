import { useState } from "react";
import { useSearchParams } from "react-router";
import { Button, Card } from "../../components/ui";
import { StudentEmptyState, StudentPage, StudentSection } from "../../components/student/StudentUI";
import { StudentResearchCard } from "../../components/student/StudentResearchCard";
import { publicResearch } from "../public/publicResearch";
import type { StudentResearchFilters } from "../../types/studentResearch";
import { filterStudentResearch, studentResearchFilterFields, studentResearchFilterOptions } from "../../utils/studentResearch";
import "./research-repository.css";

export default function Research_Repository() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const filters: StudentResearchFilters = {
    program: params.get("program") ?? "", department: params.get("department") ?? "",
    year: params.get("year") ?? "", domain: params.get("domain") ?? "", access: params.get("access") ?? "",
  };
  const hasFilters = studentResearchFilterFields.some(({ key }) => Boolean(filters[key]));
  const [advancedOpen, setAdvancedOpen] = useState(hasFilters);
  const records = filterStudentResearch(publicResearch, query, filters);
  function update(key: "q" | keyof StudentResearchFilters, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }
  function clearSearch() {
    const next = new URLSearchParams(params);
    next.delete("q");
    studentResearchFilterFields.forEach(({ key }) => next.delete(key));
    setParams(next, { replace: true });
  }
  return (
    <StudentPage title="Research Repository" description="Explore research across disciplines and review the available repository records.">
      <StudentSection title="Search research" description="Find research by title, keyword, author, or domain.">
        <form role="search" onSubmit={event => event.preventDefault()}>
          <div className="student-search-row">
            <div className="submit-field">
              <label htmlFor="student-repository-search">Search repository</label>
              <input id="student-repository-search" type="search" value={query}
                placeholder="Search by title, keyword, author, or domain" onChange={event => update("q", event.target.value)} />
            </div>
            <Button variant="primary" type="button" aria-expanded={advancedOpen} aria-controls="student-repository-filters"
              onClick={() => setAdvancedOpen(open => !open)}>
              Advanced search{hasFilters ? " (filters applied)" : ""}
            </Button>
          </div>
          <fieldset id="student-repository-filters" className="student-research-filters" hidden={!advancedOpen}>
            <legend className="sr-only">Advanced search filters</legend>
            {studentResearchFilterFields.map(({ key, label, allLabel }) => {
              const options = studentResearchFilterOptions(publicResearch, key);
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
        </form>
        {(query || hasFilters) && <div className="student-research-search-summary">
          <span>Search and filters applied</span>
          <Button variant="quiet" type="button" onClick={clearSearch}>Clear search &amp; filters</Button>
        </div>}
      </StudentSection>
      <p className="student-result-description" role="status">{records.length} research record{records.length === 1 ? "" : "s"} found</p>
      {records.length === 0 ? <Card>
        <StudentEmptyState title="No research found">Try another search or clear a filter to browse more research.</StudentEmptyState>
        <Button onClick={clearSearch}>Clear search &amp; filters</Button>
      </Card> : <div className="student-research-grid">
        {records.map(record => <StudentResearchCard key={record.id} record={record} />)}
      </div>}
    </StudentPage>
  );
}
