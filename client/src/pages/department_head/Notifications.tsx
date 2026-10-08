import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
const notifications = [
  { title: "Final review pending", description: "Two manuscripts require department head approval before archival release." },
  { title: "Revision re-submission", description: "A student submitted updated metadata for a revised manuscript." },
  { title: "Adviser workload summary", description: "Two advisers are nearing their review capacity for this cycle." },
];

export default function HeadNotifications() {
  return (
    <WorkspacePage title="Department notifications" description="Follow department approval requests, resubmissions, and workload updates.">

      <div className="space-y-3.5">
        {notifications.map((item) => (
          <article key={item.title} className="surface-card role-card">
            <h2 className="text-lg font-semibold text-slate-900">{item.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{item.description}</p>
          </article>
        ))}
      </div>
    </WorkspacePage>
  );
}
