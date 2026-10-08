import { WorkspacePage, WorkspaceStatus } from "../../components/workspace/WorkspaceUI";
import { Link } from "react-router";

const records = [
  { title: "Digital media ethics in university communities", status: "Published", year: "2026" },
  { title: "Predictive analysis for retention", status: "Approved", year: "2025" },
  { title: "Institutional research impact review", status: "Archived", year: "2024" },
];

export default function HeadRepository() {
  return (
    <WorkspacePage title="Departmental research repository" description="Browse departmental research and its publication and archive status.">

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
              <Link className="button button-secondary button-md" to="/head/manuscripts">
                View in manuscript list
              </Link>
            </div>
          </article>
        ))}
      </div>
    </WorkspacePage>
  );
}
