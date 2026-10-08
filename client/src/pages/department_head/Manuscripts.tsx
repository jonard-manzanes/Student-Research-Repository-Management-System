import { WorkspacePage, WorkspaceStatus } from "../../components/workspace/WorkspaceUI";
import { Link } from "react-router";

const manuscripts = [
  { id: 1, title: "Institutional impact and community health systems", status: "Pending final review" },
  { id: 2, title: "Learning analytics for retention forecasting", status: "Revision requested" },
  { id: 3, title: "Sustainable design in local communities", status: "Approved" },
];

export default function Manuscripts() {
  return (
    <WorkspacePage title="Department manuscripts" description="Review department manuscripts and their current approval status.">

      <div className="space-y-3.5">
        {manuscripts.map((manuscript) => (
          <article key={manuscript.id} className="surface-card role-card">
            <div className="role-record-heading">
              <h2 className="text-lg font-semibold text-slate-900">{manuscript.title}</h2>
              <WorkspaceStatus status={manuscript.status} />
            </div>
            <div className="mt-4">
              <Link className="button button-secondary button-md" to={`/head/manuscripts/${manuscript.id}`}>
                Open final review
              </Link>
            </div>
          </article>
        ))}
      </div>
    </WorkspacePage>
  );
}
