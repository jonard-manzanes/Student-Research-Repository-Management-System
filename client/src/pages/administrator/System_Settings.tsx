import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
const settings = [
  { title: "Role-based permissions", detail: "Review and align permission rules for role access." },
  { title: "Metadata configuration", detail: "Manage custom metadata and repository input fields." },
  { title: "Notification settings", detail: "Configure user and system notifications without changing backend logic." },
  { title: "Security settings", detail: "Review authentication and session safety controls." },
  { title: "Backup settings", detail: "Monitor archive backup availability and retention settings." },
];

export default function System_Settings() {
  return (
    <WorkspacePage title="Repository configuration" description="Review repository configuration, security, and backup information.">

      <div className="space-y-3.5">
        {settings.map((setting) => (
          <article key={setting.title} className="surface-card role-card">
            <h2 className="text-lg font-semibold text-slate-900">{setting.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{setting.detail}</p>
          </article>
        ))}
      </div>
    </WorkspacePage>
  );
}
