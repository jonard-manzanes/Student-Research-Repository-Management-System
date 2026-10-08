import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
import { Link } from "react-router";

const stats = [
  { label: "Pending reviews", value: "5" },
  { label: "Revision requests", value: "3" },
  { label: "Approved manuscripts", value: "22" },
  { label: "Assigned students", value: "18" },
];

const items = [
  "Review the newly assigned final-year project drafts.",
  "Approve or request revisions for the current manuscript queue.",
  "Monitor the active revision schedule and due dates.",
];

const summaryDescriptions = [
  "Manuscripts awaiting review",
  "Active revision requests",
  "Completed approvals",
  "Students assigned to you"
];

export default function AdviserDashboard() {
  return (
    <WorkspacePage title="Adviser dashboard" description="Keep track of pending reviews, revision requests, and assigned students.">

      <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat, index) => (
          <div key={stat.label} className="surface-card role-card">
            <p className="text-sm text-slate-500">{stat.label}</p>
            <p className="mt-3 text-2xl font-bold text-slate-900">{stat.value}</p>
            <span className="role-summary-helper">{summaryDescriptions[index]}</span>
          </div>
        ))}
      </div>

      <div className="grid gap-3.5 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="surface-card role-card">
          <h2 className="text-lg font-semibold text-slate-900">Priority review queue</h2>
          <ul className="mt-4 space-y-3 text-sm text-slate-600">
            {items.map((item) => (
              <li key={item} className="role-list-item">{item}</li>
            ))}
          </ul>
        </section>

        <section className="surface-card role-card">
          <h2 className="text-lg font-semibold text-slate-900">Quick links</h2>
          <div className="mt-4 space-y-3">
            <Link className="button button-primary button-md w-full" to="/adviser/reviews">
              Open manuscript reviews
            </Link>
            <Link className="button button-secondary button-md w-full" to="/adviser/advisees">
              View advisees
            </Link>
          </div>
        </section>
      </div>
    </WorkspacePage>
  );
}
