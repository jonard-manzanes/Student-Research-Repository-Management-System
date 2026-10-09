import { useState } from "react";
import { Link } from "react-router";
import { Button } from "../ui";
import { StudentEmptyState } from "../student/StudentUI";
import { HeadContentState } from "./HeadUI";
import type { HeadResource } from "../../types/headWorkspace";
import type { StudentManuscriptDetail } from "../../types/studentManuscript";
import { filterHeadManuscripts, headManuscriptAuthors } from "../../utils/headWorkspace";
import { formatManuscriptDate, manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";

export function HeadManuscriptCollection({ resource, finalReviewsOnly = false }: {
  resource?: HeadResource<StudentManuscriptDetail[]>;
  finalReviewsOnly?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const available = resource?.data !== undefined && !resource.isLoading && !resource.error;
  const manuscripts = (resource?.data ?? []).filter(manuscript => !finalReviewsOnly || manuscript.status === "under_department_head_review");
  const statuses = [...new Set(manuscripts.map(manuscript => manuscript.status))];
  const filtered = filterHeadManuscripts(manuscripts, search, status);
  const prefix = finalReviewsOnly ? "head-approvals" : "head-manuscripts";
  return <>
    <form className="head-controls" role="search" onSubmit={event => event.preventDefault()}>
      <div className="head-field head-search-field"><label htmlFor={prefix + "-search"}>Search manuscripts</label>
        <input id={prefix + "-search"} type="search" placeholder="Title, author, or program" value={search} disabled={!available}
          aria-describedby={!available ? prefix + "-availability" : undefined} onChange={event => setSearch(event.target.value)} />
      </div>
      {!finalReviewsOnly && <div className="head-field"><label htmlFor={prefix + "-status"}>Status</label>
        <select id={prefix + "-status"} value={status} disabled={!available} onChange={event => setStatus(event.target.value)}>
          <option value="all">All statuses</option>
          {statuses.map(value => <option key={value} value={value}>{manuscriptStatusLabels[value]}</option>)}
        </select>
      </div>}
      {available && (search || status !== "all") && <Button variant="quiet" onClick={() => { setSearch(""); setStatus("all"); }}>Clear filters</Button>}
    </form>
    {!available && <p id={prefix + "-availability"} className="head-note">Search and filters require available department records.</p>}
    <HeadContentState resource={resource} unavailable="Department manuscript records are not available in this workspace.">
      <p className="head-result-count" role="status">{filtered.length} of {manuscripts.length} manuscripts</p>
      {!filtered.length ? <StudentEmptyState title={search || status !== "all" ? "No matching manuscripts" : finalReviewsOnly ? "No pending final reviews" : "No department manuscripts"}>
        {search || status !== "all" ? "Try another search or clear the filters." : "No manuscript records were returned."}
      </StudentEmptyState> : <div className="head-table-scroll">
        <table className="head-manuscript-table">
          <caption className="sr-only">{finalReviewsOnly ? "Manuscripts awaiting department head review" : "Department manuscripts"}</caption>
          <thead><tr>{["Title", "Authors", "Program", "Submitted", "Status", "Action"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{filtered.map(manuscript => <tr key={manuscript.id}>
            <td data-label="Title" className="head-manuscript-title">{manuscript.title}</td>
            <td data-label="Authors">{headManuscriptAuthors(manuscript) || "Authors not recorded"}</td>
            <td data-label="Program">{manuscript.program_name?.trim() || "Not recorded"}</td>
            <td data-label="Submitted">{formatManuscriptDate(manuscript.submitted_at)}</td>
            <td data-label="Status"><span className={"status-badge status-" + manuscriptStatusTone(manuscript.status)}>{manuscriptStatusLabels[manuscript.status]}</span></td>
            <td className="head-table-action"><Link className="student-text-link" to={"/head/manuscripts/" + manuscript.id} aria-label={"View details: " + manuscript.title}>View Details</Link></td>
          </tr>)}</tbody>
        </table>
      </div>}
    </HeadContentState>
  </>;
}
