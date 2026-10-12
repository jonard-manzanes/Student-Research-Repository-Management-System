import { Link } from "react-router";
import { Button } from "../ui";
import { HeadContentState, HeadPaginationControls, HeadEmptyState } from "./HeadUI";
import type { HeadManuscriptList, HeadQuery, HeadResource } from "../../types/headWorkspace";
import { formatManuscriptDate, manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";

export function HeadManuscriptCollection({ resource, query, update, clear, finalReviewsOnly = false }: {
  resource: HeadResource<HeadManuscriptList>; query: HeadQuery;
  update: (key: keyof HeadQuery, value: string | number) => void; clear: () => void; finalReviewsOnly?: boolean;
}) {
  const prefix = finalReviewsOnly ? "head-approvals" : "head-manuscripts";
  const records = resource.data?.items ?? [];
  const filters = resource.data?.filters;
  return <>
    <form className="head-controls" role="search" onSubmit={event => event.preventDefault()}>
      <div className="submit-field head-field head-search-field"><label htmlFor={prefix + "-search"}>Search manuscripts</label>
        <input id={prefix + "-search"} type="search" placeholder="Manuscript title" value={query.search ?? ""} onChange={event => update("search", event.target.value)} />
      </div>
      {!finalReviewsOnly && <div className="submit-field head-field"><label htmlFor={prefix + "-status"}>Status</label>
        <select id={prefix + "-status"} value={query.status ?? "all"} onChange={event => update("status", event.target.value)}>
          <option value="all">All statuses</option>
          {filters?.statuses.map(value => <option key={value} value={value}>{manuscriptStatusLabels[value]}</option>)}
        </select>
      </div>}
      <div className="submit-field head-field"><label htmlFor={prefix + "-program"}>Program</label>
        <select id={prefix + "-program"} value={query.programId ?? ""} onChange={event => update("programId", event.target.value)}>
          <option value="">All programs</option>{filters?.programs.map(program => <option key={program.id} value={program.id}>{program.name}</option>)}
        </select>
      </div>
      {(query.search || query.programId || (!finalReviewsOnly && query.status !== "all")) && <Button variant="quiet" onClick={clear}>Clear filters</Button>}
    </form>
    <HeadContentState resource={resource} unavailable="Department manuscript records are unavailable.">
      <div className="result-count-group">
{records.length > 0 && <p className="head-result-count" role="status">{resource.data?.pagination.total ?? 0} manuscripts</p>}
      {!records.length ? <HeadEmptyState>{query.search || query.programId || (!finalReviewsOnly && query.status !== "all") ? "No manuscripts match your search or filters." : finalReviewsOnly ? "No manuscripts are awaiting final review." : "No department manuscripts are available yet."}</HeadEmptyState> : <div className="head-table-scroll">
        <table className="head-manuscript-table">
          <caption className="sr-only">{finalReviewsOnly ? "Manuscripts awaiting department head review" : "Department manuscripts"}</caption>
          <thead><tr>{["Title", "Authors", "Program", "Submitted", "Status", "Action"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{records.map(manuscript => <tr key={manuscript.id}>
            <td data-label="Title" className="head-manuscript-title"><span className="head-title-clamp">{manuscript.title}</span></td>
            <td data-label="Authors">{manuscript.members.map(member => [member.first_name, member.last_name].filter(Boolean).join(" ")).join(", ") || "Authors not recorded"}</td>
            <td data-label="Program">{manuscript.program_name?.trim() || "Not recorded"}</td>
            <td data-label="Submitted">{formatManuscriptDate(manuscript.submitted_at)}</td>
            <td data-label="Status"><span className={"status-badge status-" + manuscriptStatusTone(manuscript.status)}>{manuscriptStatusLabels[manuscript.status]}</span></td>
            <td className="head-table-action"><Link className="student-text-link" to={"/head/manuscripts/" + manuscript.id} aria-label={(manuscript.permissions.canReview ? "Review: " : "View details: ") + manuscript.title}>{manuscript.permissions.canReview ? "Review" : "View Details"}</Link></td>
          </tr>)}</tbody>
        </table>
      </div>}
      </div>
{resource.data && <HeadPaginationControls pagination={resource.data.pagination} onPage={page => update("page", page)} />}
    </HeadContentState>
  </>;
}
