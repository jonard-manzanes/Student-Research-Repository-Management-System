import { Link } from "react-router";

const records = [
  { title: "Smart logistics behavior model", status: "Pending review", year: "2026" },
  { title: "Sustainable farming diagnostics", status: "Under review", year: "2025" },
  { title: "Student engagement analytics", status: "Approved", year: "2024" },
];

export default function AdviserRepository() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Research repository</p>
        <h1 className="text-3xl font-bold text-slate-900">Browse research</h1>
      </header>

      <div className="grid gap-4">
        {records.map((record) => (
          <article key={record.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{record.title}</h2>
                <p className="text-sm text-slate-600">{record.year}</p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${record.status === "Approved" ? "bg-success-soft text-success" : "bg-accent-soft text-secondary"}`}>{record.status}</span>
            </div>
            <div className="mt-4 flex gap-3">
              <Link className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700" to="/adviser/reviews">
                Review record
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
