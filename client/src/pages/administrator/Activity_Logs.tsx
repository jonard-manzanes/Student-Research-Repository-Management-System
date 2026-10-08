import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
const logs = [
  { title: "Manuscript approval", detail: "Department head approved a final manuscript for archive release." },
  { title: "Submission activity", detail: "A student uploaded a revised manuscript version to the workflow." },
  { title: "System event", detail: "A backup job completed successfully for repository records." },
];

export default function Activity_Logs() {
  return (
    <WorkspacePage title="System activity" description="Review manuscript decisions, submission activity, and repository system events.">

      <div className="space-y-3.5">
        {logs.map((log) => (
          <article key={log.title} className="surface-card role-card">
            <h2 className="text-lg font-semibold text-slate-900">{log.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{log.detail}</p>
          </article>
        ))}
      </div>
    </WorkspacePage>
  );
}
