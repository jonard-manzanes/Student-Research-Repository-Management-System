import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
import { Link } from "react-router";

const stats = [
  { label: "Research overview", value: "24 active tracks" },
  { label: "Pending final reviews", value: "12" },
  { label: "Research output", value: "94 approved" },
  { label: "Adviser workload", value: "Moderate" },
];

const items = [
  "Review the final approval queue and resolve pending department decisions.",
  "Check research output across programs and departments for accreditation reporting.",
  "Monitor adviser workload and review completion across assigned students.",
];

const summaryDescriptions = [
  "Active research tracks",
  "Awaiting department decisions",
  "Approved research output",
  "Current adviser capacity"
];

export default function HeadDashboard() {
  return (
    <WorkspacePage title="Department head dashboard" description="Monitor department research output, final reviews, and adviser workload.">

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
          <h2 className="text-lg font-semibold text-slate-900">Department priorities</h2>
          <ul className="mt-4 space-y-3 text-sm text-slate-600">
            {items.map((item) => (
              <li key={item} className="role-list-item">{item}</li>
            ))}
          </ul>
        </section>

        <section className="surface-card role-card">
          <h2 className="text-lg font-semibold text-slate-900">Quick access</h2>
          <div className="mt-4 space-y-3">
            <Link className="button button-primary button-md w-full" to="/head/manuscripts">
              Open department manuscripts
            </Link>
            <Link className="button button-secondary button-md w-full" to="/head/analytics">
              Review analytics
            </Link>
          </div>
        </section>
      </div>
    </WorkspacePage>
  );
}
