import type { ReactNode } from "react";
import type { HeadFilters, HeadQuery } from "../../types/headWorkspace";
import { manuscriptStatusLabels } from "../../utils/studentManuscript";
import { Button } from "../ui";

export function HeadReportFilters({ filters, query, update, clear, leading, className = "" }: {
  leading?: ReactNode; className?: string; filters?: HeadFilters; query: HeadQuery; update: (key: keyof HeadQuery, value: string | number) => void; clear: () => void;
}) {
  return <div className={"head-controls " + className}>
    {leading}
    <div className="submit-field head-field"><label htmlFor="head-filter-program">Program</label>
      <select id="head-filter-program" value={query.programId ?? ""} onChange={event => update("programId", event.target.value)}>
        <option value="">All programs</option>{filters?.programs.map(program => <option key={program.id} value={program.id}>{program.name}</option>)}
      </select></div>
    <div className="submit-field head-field"><label htmlFor="head-filter-year">Academic year</label>
      <select id="head-filter-year" value={query.academicYear ?? ""} disabled={!filters?.academicYears.length} onChange={event => update("academicYear", event.target.value)}>
        <option value="">All recorded years</option>{filters?.academicYears.map(year => <option key={year}>{year}</option>)}
      </select></div>
    <div className="submit-field head-field"><label htmlFor="head-filter-status">Status</label>
      <select id="head-filter-status" value={query.status ?? "all"} onChange={event => update("status", event.target.value)}>
        <option value="all">All statuses</option>{filters?.statuses.map(status => <option key={status} value={status}>{manuscriptStatusLabels[status]}</option>)}
      </select></div>
    <div className="submit-field head-field"><label htmlFor="head-filter-from">Submitted from</label><input id="head-filter-from" type="date" value={query.from ?? ""} onChange={event => update("from", event.target.value)} /></div>
    <div className="submit-field head-field"><label htmlFor="head-filter-to">Submitted through</label><input id="head-filter-to" type="date" value={query.to ?? ""} onChange={event => update("to", event.target.value)} /></div>
    <Button variant="quiet" onClick={clear}>Clear filters</Button>
  </div>;
}
