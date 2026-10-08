

const reports = [
  { title: "Accreditation reports", detail: "Annual quality and research output summary for the current academic cycle." },
  { title: "Research output reports", detail: "Departmental progress and publication activity assessment across programs." },
  { title: "Export PDF / XLSX", detail: "Record exports are available to authorized department administrators." },
];

export default function Reports() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Reports</p>
        <h1 className="text-3xl font-bold text-slate-900">Department reports</h1>
      </header>

      <div className="space-y-4">
        {reports.map((report) => (
          <article key={report.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">{report.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{report.detail}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
