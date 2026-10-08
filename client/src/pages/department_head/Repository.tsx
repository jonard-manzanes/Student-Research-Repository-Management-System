import { Link } from "react-router";

const records = [
  { title: "Digital media ethics in university communities", status: "Published", year: "2026" },
  { title: "Predictive analysis for retention", status: "Approved", year: "2025" },
  { title: "Institutional research impact review", status: "Archived", year: "2024" },
];

export default function HeadRepository() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Research repository</p>
        <h1 className="text-3xl font-bold text-slate-900">Departmental research repository</h1>
      </header>

      <div className="grid gap-4">
        {records.map((record) => (
          <article key={record.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{record.title}</h2>
                <p className="text-sm text-slate-600">{record.year}</p>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{record.status}</span>
            </div>
            <div className="mt-4 flex gap-3">
              <Link className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700" to="/head/manuscripts">
                View in manuscript list
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
