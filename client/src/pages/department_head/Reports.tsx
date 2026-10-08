import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
const reports = [
  { title: "Accreditation reports", detail: "Annual quality and research output summary for the current academic cycle." },
  { title: "Research output reports", detail: "Departmental progress and publication activity assessment across programs." },
  { title: "Export PDF / XLSX", detail: "Record exports are available to authorized department administrators." },
];

export default function Reports() {
  return (
    <WorkspacePage title="Department reports" description="Review accreditation and research output reporting information.">

      <div className="space-y-3.5">
        {reports.map((report) => (
          <article key={report.title} className="surface-card role-card">
            <h2 className="text-lg font-semibold text-slate-900">{report.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{report.detail}</p>
          </article>
        ))}
      </div>
    </WorkspacePage>
  );
}
