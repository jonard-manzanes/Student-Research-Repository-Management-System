import { useCallback, useState } from "react";
import { HeadContentState, HeadPage, HeadPaginationControls, HeadEmptyState } from "../../components/workspace/HeadUI";
import { StudentResearchCard } from "../../components/student/StudentResearchCard";
import { Button } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { useHeadQuery } from "../../hooks/useHeadQuery";
import { getHeadRepository } from "../../services/headWorkspaceService";
import type { HeadManuscriptList, HeadResource } from "../../types/headWorkspace";
import { getManuscriptKeywords } from "../../utils/manuscriptDetail";
import { manuscriptStatusLabels } from "../../utils/studentManuscript";
import "../student/research-repository.css";

export default function HeadRepository({ resource: supplied }: { resource?: HeadResource<HeadManuscriptList> }) {
  const { token } = useAuth();
  const { query, requestQuery, update, clear } = useHeadQuery();
  const [advanced, setAdvanced] = useState(Boolean(query.programId || query.year || query.status !== "all"));
  const load = useCallback((signal: AbortSignal) => getHeadRepository(token, requestQuery, signal), [token, requestQuery]);
  const resource = useHeadResource(load, supplied);
  const records = resource.data?.items ?? [];
  return <HeadPage title="Departmental research repository" description="Browse approved and archived research within your department.">
    <div className="head-repository-search">
      <form role="search" onSubmit={event => event.preventDefault()}>
        <div className="head-controls">
          <div className="submit-field head-field head-search-field"><label htmlFor="head-research-search">Title, author, or keyword</label>
            <input id="head-research-search" type="search" placeholder="Search department research" value={query.search ?? ""} onChange={event => update("search", event.target.value)} /></div>
          <Button aria-expanded={advanced} aria-controls="head-research-filters" onClick={() => setAdvanced(value => !value)}>Filters</Button>
          {(query.search || query.programId || query.year || query.status !== "all") && <Button variant="quiet" onClick={clear}>Clear filters</Button>}
        </div>
        <fieldset id="head-research-filters" className="head-controls head-research-filters" hidden={!advanced}>
          <legend className="sr-only">Research filters</legend>
          <div className="submit-field head-field"><label htmlFor="head-research-program">Program</label><select id="head-research-program" value={query.programId ?? ""} onChange={event => update("programId", event.target.value)}>
            <option value="">All programs</option>{resource.data?.filters.programs.map(program => <option key={program.id} value={program.id}>{program.name}</option>)}</select></div>
          <div className="submit-field head-field"><label htmlFor="head-research-year">Research year</label><select id="head-research-year" value={query.year ?? ""} onChange={event => update("year", event.target.value)}>
            <option value="">All years</option>{resource.data?.filters.years.map(year => <option key={year} value={year}>{year}</option>)}</select></div>
          <div className="submit-field head-field"><label htmlFor="head-research-status">Status</label><select id="head-research-status" value={query.status ?? "all"} onChange={event => update("status", event.target.value)}>
            <option value="all">All statuses</option>{resource.data?.filters.statuses.map(status => <option key={status} value={status}>{manuscriptStatusLabels[status]}</option>)}</select></div>
        </fieldset>
      </form>
      <p className="head-note">Showing research from your department. Eligible research metadata is also visible in the public catalog; PDFs require institutional sign-in. Research year uses the recorded approval date, or archive/submission date when unavailable.</p>
    </div>
    <HeadContentState resource={resource} unavailable="Department research is unavailable.">
      <div className="result-count-group">
{records.length > 0 && <p className="head-result-count" role="status">{resource.data?.pagination.total ?? 0} research records found</p>}
      {!records.length ? <HeadEmptyState>No approved research matches your search or filters.</HeadEmptyState> :
        <div className="student-research-grid head-research-grid">{records.map(record => <StudentResearchCard key={record.id}
          record={{ id: String(record.id), title: record.title, authors: record.members.map(member => member.first_name + " " + member.last_name), program: record.program_name ?? undefined,
            year: record.research_year ?? undefined, abstract: record.abstract ?? undefined, keywords: getManuscriptKeywords(record.keywords), status: "Restricted" }}
          detailsTo={"/head/repository/" + record.id} accessLabel="Institutional" actionLabel="View Research"
          metadata={<p className="head-note">{manuscriptStatusLabels[record.status]}{record.department_name ? " · " + record.department_name : ""}</p>} />)}</div>}
      </div>
{resource.data && <HeadPaginationControls pagination={resource.data.pagination} onPage={page => update("page", page)} />}
    </HeadContentState>
  </HeadPage>;
}
