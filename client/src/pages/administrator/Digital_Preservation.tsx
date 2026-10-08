import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
const checks = [
  { name: "Archived files", status: "Healthy" },
  { name: "PDF/A conversion", status: "In progress" },
  { name: "File integrity", status: "Verified" },
  { name: "Backup history", status: "Current" },
];

export default function Digital_Preservation() {
  return (
    <WorkspacePage title="Archive integrity overview" description="Review archived files, conversion progress, and preservation integrity.">

      <div className="grid gap-3.5 md:grid-cols-2">
        {checks.map((check) => (
          <div key={check.name} className="surface-card role-card">
            <p className="text-sm text-slate-500">{check.name}</p>
            <p className="mt-3 text-lg font-semibold text-slate-900">{check.status}</p>
          </div>
        ))}
      </div>
    </WorkspacePage>
  );
}
