import { useCallback, useState } from "react";
import { Search } from "lucide-react";
import { WorkspaceEmptyState, WorkspacePage } from "../../components/workspace/WorkspaceUI";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getAdviserAdvisees } from "../../services/adviserReviewService";
import { filterAssignedStudents, groupAssignedStudents } from "../../utils/adviserAdvisees";
import "./my-advisees.css";
import { AdviserAssignmentManagement } from '../../components/workspace/AdviserAssignmentManagement';

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

// Roster of currently assigned students; manuscript progress lives on Manuscript Reviews.
export default function My_Advices() {
  const { token } = useAuth();
  const [search, setSearch] = useState("");
  const load = useCallback((signal: AbortSignal) => getAdviserAdvisees(token, signal), [token]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const assigned = filterAssignedStudents(groupAssignedStudents(data?.students ?? []), "");
  const matchingStudents = filterAssignedStudents(assigned, search)
    .sort((left, right) => left.name.localeCompare(right.name));
  const filtered = Boolean(search.trim());
  return <WorkspacePage title="My Advisees" description="View the students currently assigned to you."
    action={<AdviserAssignmentManagement />}>
    {isLoading ? <Card className="advisee-directory"><LoadingState label="Loading your assigned students" /></Card> : error ?
      <Card className="advisee-directory"><ErrorState title="Could not load advisees" description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && <>
      {assigned.length > 0 && <div className="advisee-toolbar">
        <form className="submit-field advisee-search" role="search" onSubmit={event => event.preventDefault()}>
          <label htmlFor="advisee-search" className="sr-only">Search students by name or program</label>
          <Search size={16} aria-hidden="true" />
          <input id="advisee-search" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search students..." />
        </form>
        <p className="advisee-result-count" role="status">{filtered ? `${matchingStudents.length} of ${assigned.length}` : assigned.length} assigned student{assigned.length === 1 ? "" : "s"}</p>
      </div>}
      {matchingStudents.length > 0 ? <Card className="advisee-directory">
        <ul className="advisee-list">{matchingStudents.map(student => {
          const name = student.name.trim() || "Student name unavailable";
          return <li key={student.id} className="advisee-row">
            <span className="advisee-initials" aria-hidden="true">{initials(student.name)}</span>
            <div className="advisee-details">
              <h2>{name}</h2>
              <p>{student.program_name || "Program unavailable"}</p>
            </div>
            <div className="advisee-manuscripts" aria-label={"Manuscripts by " + name}>
              {student.manuscripts.length ? <>
                {student.manuscripts.slice(0, 2).map(manuscript => {
                  const title = manuscript.title?.trim() || "Untitled manuscript";
                  return <p key={manuscript.id} className="advisee-manuscript-title" title={title}>{title}</p>;
                })}
                {student.manuscripts.length > 2 && <p className="advisee-manuscript-more">+{student.manuscripts.length - 2} more</p>}
              </> : <p className="advisee-manuscript-more">No manuscript yet</p>}
            </div>
          </li>;
        })}</ul>
      </Card> : <Card className="advisee-directory">
        <WorkspaceEmptyState title={filtered ? "No matching students" : "No assigned students"}
          description={filtered ? "Try another student name or program." : "Students appear here once you approve their join request or your Department Head assigns them to you."}
          action={filtered ? <Button onClick={() => setSearch("")}>Clear search</Button> : undefined} />
      </Card>}
    </>}
  </WorkspacePage>;
}
