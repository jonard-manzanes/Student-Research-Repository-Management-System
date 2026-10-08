import { WorkspacePage, WorkspaceStatus } from "../../components/workspace/WorkspaceUI";
import { Link } from "react-router";

const advisees = [
  { name: "Jane Student", manuscript: "AI-assisted modeling for campus services", status: "In review" },
  { name: "Noah Santos", manuscript: "Sustainable microgrid innovations", status: "Revision requested" },
  { name: "Claire Lim", manuscript: "Community health systems study", status: "Approved" },
];

export default function My_Advices() {
  return (
    <WorkspacePage title="Student list" description="View assigned students and the review status of their research.">

      <div className="grid gap-3.5">
        {advisees.map((student) => (
          <article key={student.name} className="surface-card role-card">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{student.name}</h2>
                <p className="text-sm text-slate-600">{student.manuscript}</p>
              </div>
              <WorkspaceStatus status={student.status} />
            </div>
            <div className="mt-4">
              <Link className="button button-secondary button-md" to="/adviser/reviews">
                View manuscript
              </Link>
            </div>
          </article>
        ))}
      </div>
    </WorkspacePage>
  );
}
