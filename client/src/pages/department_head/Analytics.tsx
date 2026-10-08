import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
const metrics = [
  { label: "Research by program", value: "7 academic programs" },
  { label: "Research by year", value: "2026 cycle" },
  { label: "Research by department", value: "4 departments" },
  { label: "Research by domain", value: "12 domains" },
];

export default function Analytics() {
  return (
    <WorkspacePage title="Department analytics" description="Review research coverage across programs, years, departments, and domains.">

      <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="surface-card role-card">
            <p className="text-sm text-slate-500">{metric.label}</p>
            <p className="mt-3 text-lg font-semibold text-slate-900">{metric.value}</p>
          </div>
        ))}
      </div>
    </WorkspacePage>
  );
}
