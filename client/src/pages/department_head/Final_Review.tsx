import { WorkspacePage, WorkspaceStatus } from "../../components/workspace/WorkspaceUI";
const reviews = [
  { title: "Institutional impact and community health systems", status: "Ready for final review" },
  { title: "Learning analytics for retention forecasting", status: "Awaiting adviser remarks" },
];

export default function Final_Review() {
  return (
    <WorkspacePage title="Pending final approvals" description="Review manuscript readiness for final department approval.">

      <div className="space-y-3.5">
        {reviews.map((item) => (
          <article key={item.title} className="surface-card role-card">
            <h2 className="text-lg font-semibold text-slate-900">{item.title}</h2>
            <div className="mt-2"><WorkspaceStatus status={item.status} /></div>
          </article>
        ))}
      </div>
    </WorkspacePage>
  );
}
