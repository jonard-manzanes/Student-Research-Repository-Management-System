import { Link } from "react-router";
import { useCallback, useState } from "react";
import { WorkspaceEmptyState, WorkspacePage } from "../../components/workspace/WorkspaceUI";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getAdviserAdvisees, getReviewableManuscript } from "../../services/adviserReviewService";
import type { AdviseeStatusFilter } from "../../types/adviserReview";
import { filterAdviserAdvisees, groupAssignedStudents } from "../../utils/adviserAdvisees";
import { formatManuscriptDate, manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";
import "./my-advisees.css";
import { AdviserAssignmentManagement } from '../../components/workspace/AdviserAssignmentManagement';

const statuses: { value: AdviseeStatusFilter; label: string }[] = [
  { value: "all", label: "All statuses" },
  ...Object.entries(manuscriptStatusLabels).map(([value, label]) => ({ value: value as AdviseeStatusFilter, label })),
  { value: "none", label: "No manuscripts" },
];

export default function My_Advices() {
  const { token } = useAuth();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<AdviseeStatusFilter>("all");
  const load = useCallback(async (signal: AbortSignal) => {
    const list = await getAdviserAdvisees(token, signal);
    const students = groupAssignedStudents(list.students);
    const revisionIds = [...new Set(students.flatMap(student => student.manuscripts)
      .filter(manuscript => manuscript.status === "revision_required").map(manuscript => manuscript.id))];
    const deadlines = await Promise.all(revisionIds.map(async id => {
      if (signal.aborted || !token) return null;
      try {
        const detail = await getReviewableManuscript(token, String(id));
        return detail.activeRevision ? { manuscriptId: id, ...detail.activeRevision } : null;
      } catch { return null; }
    }));
    return { ...list, students, deadlines: deadlines.filter(deadline => deadline !== null) };
  }, [token]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const students = groupAssignedStudents(data?.students ?? []);
  const matchingStudents = filterAdviserAdvisees(students, search, status);
  const manuscriptCount = new Set(matchingStudents.flatMap(student => student.manuscripts.map(manuscript => manuscript.id))).size;
  const filtered = Boolean(search.trim() || status !== "all");
  return <WorkspacePage title="My Advisees" description="View your assigned students and their manuscript progress."
    action={<AdviserAssignmentManagement />}>
    <div className="advisee-controls">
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
    </div>
    {isLoading ? <Card><LoadingState label="Loading your assigned students" /></Card> : error ?
      <Card><ErrorState title="Could not load advisees" description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && <>
      <div className="result-count-group">
      <p className="advisee-result-count" role="status">{manuscriptCount} manuscript{manuscriptCount === 1 ? "" : "s"} · {matchingStudents.length} assigned student{matchingStudents.length === 1 ? "" : "s"}</p>
      {matchingStudents.length > 0 ? <div className="advisee-records">{matchingStudents.map(student =>
        <Card key={student.id} className="advisee-monitor-card">
          <header className="advisee-student-header">
            <h2>{student.name || "Student name unavailable"}</h2>
            {student.is_assigned === false && <span className="status-badge status-draft">Previous association</span>}
            <p className="advisee-program">{student.program_name || "Program unavailable"}</p>
          </header>
          {student.manuscripts.length ? <section className="advisee-manuscripts-section" aria-label={"Manuscripts by " + (student.name || "this student")}>
            <p className="advisee-section-label">{student.manuscripts.length === 1 ? "Latest manuscript" : "Manuscripts"}</p>
            <ul className="advisee-manuscripts">{student.manuscripts.map(manuscript => {
              const deadline = manuscript.status === "revision_required" ? data.deadlines?.find(item => item.manuscriptId === manuscript.id) : null;
              const title = manuscript.title || "Manuscript title unavailable";
              return <li key={manuscript.id} className="advisee-manuscript-row">
                <h3 className="advisee-monitor-title" title={title}><span className="line-clamp-2">{title}</span></h3>
                <div className="advisee-manuscript-footer">
                  <div className="advisee-monitor-progress">
                    <span className={"status-badge status-" + manuscriptStatusTone(manuscript.status)}>{manuscriptStatusLabels[manuscript.status] || "Status unavailable"}</span>
                    {manuscript.latest_version != null && <span className="advisee-version">v{manuscript.latest_version}</span>}
                    {deadline?.due_date && <span className="advisee-deadline">Revision due <time dateTime={deadline.due_date}>{formatManuscriptDate(deadline.due_date)}</time></span>}
                  </div>
                  <Link className="advisee-view-link" to={"/adviser/reviews/" + manuscript.id} aria-label={"View manuscript: " + title}>View Manuscript</Link>
                </div>
              </li>;
            })}</ul>
          </section> : <p className="advisee-empty-manuscripts">No manuscripts yet.</p>}
        </Card>
      )}</div> : <Card>
        <WorkspaceEmptyState title={filtered ? "No matching manuscripts or students" : "No assigned students"}
          description={filtered ? "Try another student name, manuscript title or status." : "Assigned students and their manuscript progress will appear here."}
          action={filtered ? <Button onClick={() => { setSearch(""); setStatus("all"); }}>Clear filters</Button> : undefined} />
      </Card>}
</div>
    </>}
  </WorkspacePage>;
}
