import { Link } from "react-router";

const records = [
  { title: "Adaptive learning feedback model", type: "Education", year: "2026", access: "Public" },
  { title: "Soil moisture monitoring system", type: "Agriculture", year: "2025", access: "Institutional" },
  { title: "Campus mobility route optimization", type: "Urban Planning", year: "2024", access: "Public" },
];

export default function Research_Repository() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Research repository</p>
        <h1 className="text-3xl font-bold text-slate-900">Browse and search research</h1>
      </header>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row">
        <input
          aria-label="Search repository"
          className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-500"
          placeholder="Search by title, keyword, author, or domain"
        />
        <button className="rounded-md bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800" type="button">
          Advanced search
        </button>
      </div>

      <div className="grid gap-4">
        {records.map((record) => (
          <article key={record.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{record.title}</h2>
                <p className="text-sm text-slate-600">{record.type} · {record.year}</p>
              </div>
              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{record.access}</span>
            </div>
            <div className="mt-4 flex gap-3">
              <Link className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" to="/student/manuscripts">
                Related research
              </Link>
              <Link className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800" to="/student/submit">
                View details
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
