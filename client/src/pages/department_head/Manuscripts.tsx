

import { Link } from "react-router";

const manuscripts = [
  { id: 1, title: "Institutional impact and community health systems", status: "Pending final review" },
  { id: 2, title: "Learning analytics for retention forecasting", status: "Revision requested" },
  { id: 3, title: "Sustainable design in local communities", status: "Approved" },
];

export default function Manuscripts() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Manuscripts</p>
        <h1 className="text-3xl font-bold text-slate-900">Department manuscripts</h1>
      </header>

      <div className="space-y-4">
        {manuscripts.map((manuscript) => (
          <article key={manuscript.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-slate-900">{manuscript.title}</h2>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${manuscript.status === "Approved" ? "bg-success-soft text-success" : manuscript.status === "Revision requested" ? "bg-warning-soft text-warning" : "bg-accent-soft text-secondary"}`}>{manuscript.status}</span>
            </div>
            <div className="mt-4">
              <Link className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" to={`/head/manuscripts/${manuscript.id}`}>
                Open final review
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
