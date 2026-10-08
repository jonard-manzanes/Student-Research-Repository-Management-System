import { WorkspacePage, WorkspaceStatus } from "../../components/workspace/WorkspaceUI";
import { Link } from "react-router";

const records = [
  { title: "Smart logistics behavior model", status: "Pending review", year: "2026" },
  { title: "Sustainable farming diagnostics", status: "Under review", year: "2025" },
  { title: "Student engagement analytics", status: "Approved", year: "2024" },
];

export default function AdviserRepository() {
  return (
    <WorkspacePage title="Browse research" description="Browse research records and their current review status.">

      <div className="grid gap-3.5">
        {records.map((record) => (
          <article key={record.title} className="surface-card role-card">
            <div className="role-record-heading">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{record.title}</h2>
                <p className="text-sm text-slate-600">{record.year}</p>
              </div>
              <WorkspaceStatus status={record.status} />
            </div>
            <div className="role-card-actions">
              <Link className="button button-secondary button-md" to="/adviser/reviews">
                Review record
              </Link>
            </div>
          </article>
        ))}
      </div>
    </WorkspacePage>
  );
}
