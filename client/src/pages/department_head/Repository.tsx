import { useState } from "react";
import { useSearchParams } from "react-router";
import { HeadContentState, HeadPage } from "../../components/workspace/HeadUI";
import { StudentEmptyState, StudentSection } from "../../components/student/StudentUI";
import { StudentResearchCard } from "../../components/student/StudentResearchCard";
import { Button } from "../../components/ui";
import type { HeadResource } from "../../types/headWorkspace";
import type { StudentResearchFilters, StudentResearchRecord } from "../../types/studentResearch";
import { filterStudentResearch, studentResearchFilterOptions } from "../../utils/studentResearch";
import "../student/research-repository.css";

export default function HeadRepository({ resource }: { resource?: HeadResource<StudentResearchRecord[]> }) {
  const [params, setParams] = useSearchParams();
  const [advanced, setAdvanced] = useState(() => ["program", "year", "access"].some(key => Boolean(params.get(key))));
  const query = params.get("q") ?? "";
  const filters: StudentResearchFilters = {
    program: params.get("program") ?? "", year: params.get("year") ?? "", access: params.get("access") ?? "",
    department: "", domain: "",
  };
  const available = resource?.data !== undefined && !resource.isLoading && !resource.error;
  const records = resource?.data ?? [];
  const matches = filterStudentResearch(records, query, filters);
  const hasFilters = Boolean(query || filters.program || filters.year || filters.access);
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  }
  function clear() {
    const next = new URLSearchParams(params);
    ["q", "program", "year", "access"].forEach(key => next.delete(key));
    setParams(next, { replace: true });
  }
  return <HeadPage title="Departmental research repository" description="Discover published research and its available metadata.">
    <StudentSection title="Search research">
      <form role="search" onSubmit={event => event.preventDefault()}>
        <div className="head-controls">
          <div className="head-field head-search-field"><label htmlFor="head-research-search">Title, author, or keyword</label>
            <input id="head-research-search" type="search" placeholder="Search published research" value={query} disabled={!available}
              aria-describedby={!available ? "head-research-availability" : undefined} onChange={event => update("q", event.target.value)} /></div>
          <Button aria-expanded={advanced} aria-controls="head-research-filters" disabled={!available} onClick={() => setAdvanced(value => !value)}>Advanced search</Button>
          {available && hasFilters && <Button variant="quiet" onClick={clear}>Clear filters</Button>}
        </div>
        <fieldset id="head-research-filters" className="head-controls head-research-filters" hidden={!advanced}>
          <legend className="sr-only">Research filters</legend>
          {([
            { key: "program", label: "Program", all: "All programs" },
            { key: "year", label: "Publication year", all: "All years" },
            { key: "access", label: "Access level", all: "All access levels" },
          ] as const).map(field => {
            const options = studentResearchFilterOptions(records, field.key);
            return <div className="head-field" key={field.key}><label htmlFor={"head-research-" + field.key}>{field.label}</label>
              <select id={"head-research-" + field.key} value={filters[field.key]} disabled={!available || !options.length} onChange={event => update(field.key, event.target.value)}>
                <option value="">{field.all}</option>{options.map(option => <option value={option} key={option}>{option}</option>)}
              </select>
            </div>;
          })}
        </fieldset>
      </form>
      {!available && <p className="head-note" id="head-research-availability">Search requires available published research records.</p>}
    </StudentSection>
    <HeadContentState resource={resource} unavailable="Published department research is not available in this workspace. Manuscript approval does not establish publication access.">
      <p className="head-result-count" role="status">{matches.length} research {matches.length === 1 ? "record" : "records"} found</p>
      {!matches.length ? <StudentEmptyState title={hasFilters ? "No matching research" : "No published research"}>
        {hasFilters ? "Try another search or clear the filters." : "No authorized research records were returned."}
      </StudentEmptyState> : <div className="student-research-grid head-research-grid">
        {matches.map(record => <StudentResearchCard key={record.id} record={record} actionLabel="View Research" />)}
      </div>}
    </HeadContentState>
  </HeadPage>;
}
