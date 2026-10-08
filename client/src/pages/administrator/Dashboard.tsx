import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
import { Link } from "react-router";

const stats = [
  { label: "Total users", value: "1,482" },
  { label: "Total manuscripts", value: "1,284" },
  { label: "Repository statistics", value: "92% active" },
  { label: "System activity", value: "Healthy" },
];

const items = [
  "Review system-wide user activity and role permissions.",
  "Check preservation integrity and QR verification records.",
  "Monitor archive health and backup completion status.",
];

const summaryDescriptions = [
  "All registered accounts",
  "Research manuscript records",
  "Active repository coverage",
  "Current operational status"
];

export default function AdminDashboard() {
  return (
    <WorkspacePage title="Administrator dashboard" description="Monitor repository health, account totals, and system activity.">

      <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat, index) => (
          <div key={stat.label} className="surface-card role-card">
            <p className="text-sm text-slate-500">{stat.label}</p>
            <p className="mt-3 text-lg font-semibold text-slate-900">{stat.value}</p>
            <span className="role-summary-helper">{summaryDescriptions[index]}</span>
          </div>
        ))}
      </div>

      <div className="grid gap-3.5 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="surface-card role-card">
          <h2 className="text-lg font-semibold text-slate-900">System activity</h2>
          <ul className="mt-4 space-y-3 text-sm text-slate-600">
            {items.map((item) => (
              <li key={item} className="role-list-item">{item}</li>
            ))}
          </ul>
        </section>

        <section className="surface-card role-card">
          <h2 className="text-lg font-semibold text-slate-900">Operational links</h2>
          <div className="mt-4 space-y-3">
            <Link className="button button-primary button-md w-full" to="/admin/users">
              Manage users
            </Link>
            <Link className="button button-secondary button-md w-full" to="/admin/settings">
              Review settings
            </Link>
          </div>
        </section>
      </div>
    </WorkspacePage>
  );
}
