import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { WorkspaceEmptyState, WorkspacePage } from "../../components/workspace/WorkspaceUI";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getAdviserAdvisees } from "../../services/adviserReviewService";
import type { AdviseeStatusFilter } from "../../types/adviserReview";
import { filterAdviserAdvisees, filterAdviserResearchGroups, groupAdviserAdvisees } from "../../utils/adviserAdvisees";
import { manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";
import "./my-advisees.css";

const statuses: { value: AdviseeStatusFilter; label: string }[] = [
  { value: "all", label: "All statuses" },
  ...Object.entries(manuscriptStatusLabels).map(([value, label]) => ({ value: value as AdviseeStatusFilter, label })),
  { value: "none", label: "No manuscripts" },
];

export default function My_Advices() {
  const { token } = useAuth();
  const { studentId } = useParams();
  const { hash } = useLocation();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<AdviseeStatusFilter>("all");
  const load = useCallback((signal: AbortSignal) => getAdviserAdvisees(token, signal), [token]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const selected = data?.students.find(student => String(student.id) === studentId);
  const students = studentId ? selected ? [selected] : [] : filterAdviserAdvisees(data?.students ?? [], search, status);
  const groups = groupAdviserAdvisees(data?.students ?? []);
  const matchingGroups = filterAdviserResearchGroups(groups, search, status);
  const withoutManuscripts = filterAdviserAdvisees(data?.students ?? [], search, "none");
  const filtered = Boolean(search.trim() || status !== "all");
  useEffect(() => {
    if (studentId && /^#manuscript-[1-9][0-9]*$/.test(hash)) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "nearest" });
  }, [studentId, hash, data]);
  return <WorkspacePage title={studentId ? "Advisee details" : "My Advisees"} description="View your assigned students and their manuscript progress.">
    {studentId && <Link className="student-text-link" to="/adviser/advisees">Back to My Advisees</Link>}
    {!studentId && <Card className="advisee-controls">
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
    </Card>}
    {isLoading ? <Card><LoadingState label="Loading your assigned students" /></Card> : error ?
      <Card><ErrorState title="Could not load advisees" description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && <>
      {!studentId && <p className="advisee-result-count" role="status">{groups.length} research group{groups.length === 1 ? "" : "s"} · {data.total} assigned student{data.total === 1 ? "" : "s"}{filtered ? ` · ${matchingGroups.length} matching research groups` : ""}</p>}
      {!studentId ? <>
        {matchingGroups.length > 0 && <div className="advisee-records">{matchingGroups.map(group =>
          <Link key={group.id} className="surface-card advisee-group-card" to={"/adviser/reviews/" + group.id}>
            <div className="advisee-group-heading"><h2>{group.title || "Manuscript title unavailable"}</h2>
              <span className={"status-badge status-" + (group.status ? manuscriptStatusTone(group.status) : "draft")}>
                {group.status ? manuscriptStatusLabels[group.status] || "Status unavailable" : "Status unavailable"}
              </span>
            </div>
            <p className="advisee-group-metadata">{group.program_name || "Program unavailable"} · {group.latest_version != null ? "Latest version: v" + group.latest_version : "Latest version unavailable"}</p>
            <div className="advisee-group-members"><h3>Research Members</h3><ul>{group.members.map(member =>
              <li key={member.id}><span>{member.name}</span>{member.author_role === "lead" && <span className="advisee-lead">Lead author</span>}</li>
            )}</ul></div>
          </Link>
        )}</div>}
        {(status === "all" || status === "none") && withoutManuscripts.length > 0 && <Card>
          <h2 className="advisee-unlinked-heading">Students without manuscripts</h2>
          <ul className="advisee-unlinked-students">{withoutManuscripts.map(student => <li key={student.id}>
            <Link to={"/adviser/advisees/" + student.id}>{student.name || "Student name unavailable"}</Link>
          </li>)}</ul><p className="advisee-empty-manuscripts">No manuscripts yet.</p>
        </Card>}
        {!matchingGroups.length && !((status === "all" || status === "none") && withoutManuscripts.length) && <Card>
          <WorkspaceEmptyState title={filtered ? "No matching research groups" : data.total ? "No research groups" : "No assigned students"}
            description={filtered ? "Try another student name, manuscript title or status." : "Assigned research groups and their members will appear here."}
            action={filtered ? <Button onClick={() => { setSearch(""); setStatus("all"); }}>Clear filters</Button> : undefined} />
        </Card>}
      </> : !students.length ? <Card><WorkspaceEmptyState title={studentId ? "Student unavailable" : filtered ? "No matching students" : "No assigned students"}
        description={studentId ? "This student is not currently assigned to you." : filtered ? "Try another student name, manuscript title or status." : "Assigned student authors and group members will appear here."}
        action={!studentId && filtered ? <Button onClick={() => { setSearch(""); setStatus("all"); }}>Clear filters</Button> : undefined} /></Card> :
      <div className="advisee-records">{students.map(student => <Card key={student.id} className="advisee-card">
        <div className="advisee-student-heading"><h2>{studentId ? student.name : <Link to={"/adviser/advisees/" + student.id}>{student.name}</Link>}</h2>
          <p>{student.program_name || "Program not recorded"}{studentId && student.department_name ? " · " + student.department_name : ""}</p>
        </div>
        {!student.manuscripts.length ? <p className="advisee-empty-manuscripts">No manuscripts yet.</p> : <ul className="advisee-manuscripts">
          {student.manuscripts.map(manuscript => <li key={manuscript.id} id={studentId ? "manuscript-" + manuscript.id : undefined}>
            <Link className="advisee-manuscript" to={manuscript.status === "under_adviser_review" ? "/adviser/reviews/" + manuscript.id : "/adviser/advisees/" + student.id + "#manuscript-" + manuscript.id}>
              <div><h3>{manuscript.title}</h3><p>{manuscript.author_role === "lead" ? "Lead author" : "Research group member"}{manuscript.latest_version !== null ? " · Latest version: v" + manuscript.latest_version : ""}</p></div>
              <span className={"status-badge status-" + manuscriptStatusTone(manuscript.status)}>{manuscriptStatusLabels[manuscript.status]}</span>
            </Link>
          </li>)}
        </ul>}
      </Card>)}</div>}
    </>}
  </WorkspacePage>;
}
