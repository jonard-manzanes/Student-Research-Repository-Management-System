import { WorkspacePage, WorkspaceStatus } from "../../components/workspace/WorkspaceUI";
const history = [
  { title: "Campus services manuscript", decision: "Approved", date: "20 May 2026" },
  { title: "Energy impact study", decision: "Revision requested", date: "18 May 2026" },
  { title: "Community archive system", decision: "Approved", date: "09 May 2026" },
];

export default function Review_History() {
  return (
    <WorkspacePage title="Adviser review history" description="Review previous manuscript decisions and review dates.">

      <div className="space-y-3.5">
        {history.map((item) => (
          <article key={item.title} className="surface-card role-card">
            <div className="role-record-heading">
              <h2 className="text-lg font-semibold text-slate-900">{item.title}</h2>
              <WorkspaceStatus status={item.decision} />
            </div>
            <p className="mt-2 text-sm text-slate-600">Reviewed on {item.date}</p>
          </article>
        ))}
      </div>
    </WorkspacePage>
  );
}
