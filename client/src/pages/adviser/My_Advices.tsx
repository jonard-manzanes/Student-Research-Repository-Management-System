import { Link } from "react-router";
import { useCallback, useState } from "react";
import { WorkspaceEmptyState, WorkspacePage } from "../../components/workspace/WorkspaceUI";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getAdviserAdvisees } from "../../services/adviserReviewService";
import type { AdviseeStatusFilter } from "../../types/adviserReview";
import { filterAdviserAdvisees, filterAssignedManuscripts, collectAssignedManuscripts } from "../../utils/adviserAdvisees";
import { manuscriptReviewStages, manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";
import "./my-advisees.css";

const statuses: { value: AdviseeStatusFilter; label: string }[] = [
  { value: "all", label: "All statuses" },
  ...Object.entries(manuscriptStatusLabels).map(([value, label]) => ({ value: value as AdviseeStatusFilter, label })),
  { value: "none", label: "No manuscripts" },
];

export default function My_Advices() {
  const { token } = useAuth();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<AdviseeStatusFilter>("all");
  const load = useCallback((signal: AbortSignal) => getAdviserAdvisees(token, signal), [token]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const manuscripts = collectAssignedManuscripts(data?.students ?? []);
  const matchingManuscripts = filterAssignedManuscripts(manuscripts, search, status);
  const withoutManuscripts = [...new Map(filterAdviserAdvisees(data?.students ?? [], search, "none").map(student => [student.id, student])).values()];
  const showWithoutManuscripts = (status === "all" || status === "none") && withoutManuscripts.length > 0;
  const totalStudents = new Set(data?.students.map(student => student.id)).size;
  const matchingStudents = new Set([
    ...matchingManuscripts.flatMap(manuscript => manuscript.members.map(member => member.id)),
    ...(showWithoutManuscripts ? withoutManuscripts.map(student => student.id) : []),
  ]).size;
  const filtered = Boolean(search.trim() || status !== "all");
  return <WorkspacePage title="My Advisees" description="View your assigned students and their manuscript progress.">
    <Card className="advisee-controls">
      <form className="advisee-control-grid" role="search" onSubmit={event => event.preventDefault()}>
        <div className="submit-field"><label htmlFor="advisee-search">Search students or manuscripts</label>
          <input id="advisee-search" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Student name or manuscript title" />
        </div>
        <div className="submit-field"><label htmlFor="advisee-status">Manuscript status</label>
          <select id="advisee-status" value={status} onChange={event => {
            const option = statuses.find(item => item.value === event.target.value);
            if (option) setStatus(option.value);
          }}>{statuses.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
        </div>
      </form>
    </Card>
    {isLoading ? <Card><LoadingState label="Loading your assigned students" /></Card> : error ?
      <Card><ErrorState title="Could not load advisees" description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && <>
      <div className="result-count-group">
<p className="advisee-result-count" role="status">{manuscripts.length} manuscript{manuscripts.length === 1 ? "" : "s"} ? {totalStudents} assigned student{totalStudents === 1 ? "" : "s"}
        {filtered && <span> ? Showing {matchingManuscripts.length} manuscript{matchingManuscripts.length === 1 ? "" : "s"} and {matchingStudents} student{matchingStudents === 1 ? "" : "s"}</span>}
      </p>
      {matchingManuscripts.length > 0 && <div className="advisee-records">{matchingManuscripts.map(manuscript =>
        <Card key={manuscript.id} className="advisee-monitor-card">
          <section className="advisee-authors" aria-labelledby={"advisee-students-" + manuscript.id}>
            <div className="advisee-students-heading">
              <h2 className="advisee-section-label" id={"advisee-students-" + manuscript.id}>Assigned Students ({manuscript.members.length})</h2>
              <p className="advisee-program">{manuscript.program_name || "Program unavailable"}</p>
            </div>
            <ul>{manuscript.members.map(member => <li key={member.id}>{member.name}</li>)}</ul>
          </section>
          <section className="advisee-research" aria-labelledby={"advisee-research-" + manuscript.id}>
            <h2 className="advisee-section-label" id={"advisee-research-" + manuscript.id}>Research Manuscript</h2>
            <div className="advisee-monitor-heading">
              <h3 className="advisee-monitor-title">{manuscript.title || "Manuscript title unavailable"}</h3>
              <span className={"status-badge status-" + (manuscript.status ? manuscriptStatusTone(manuscript.status) : "draft")}>
                {manuscript.status ? manuscriptStatusLabels[manuscript.status] || "Status unavailable" : "Status unavailable"}
              </span>
            </div>
            {manuscript.status === "revision_required" && <Link className="student-text-link" to={"/adviser/reviews/" + manuscript.id}>Manage revision deadline</Link>}
            <p className="advisee-monitor-progress">
              <span>{manuscript.latest_version != null ? "Latest version: v" + manuscript.latest_version : "Latest version unavailable"}</span>
              {manuscript.status && manuscriptReviewStages[manuscript.status] && <span>Review stage: {manuscriptReviewStages[manuscript.status]}</span>}
            </p>
          </section>
        </Card>
      )}</div>}
      {showWithoutManuscripts && <Card>
        <h2 className="advisee-unlinked-heading">Students without manuscripts</h2>
        <ul className="advisee-unlinked-students">{withoutManuscripts.map(student => <li key={student.id}>{student.name || "Student name unavailable"}</li>)}</ul>
        <p className="advisee-empty-manuscripts">No manuscripts yet.</p>
      </Card>}
      {!matchingManuscripts.length && !showWithoutManuscripts && <Card>
        <WorkspaceEmptyState title={filtered ? "No matching manuscripts or students" : totalStudents ? "No manuscripts" : "No assigned students"}
          description={filtered ? "Try another student name, manuscript title or status." : "Assigned students and their manuscript progress will appear here."}
          action={filtered ? <Button onClick={() => { setSearch(""); setStatus("all"); }}>Clear filters</Button> : undefined} />
      </Card>}
</div>
    </>}
  </WorkspacePage>;
}
