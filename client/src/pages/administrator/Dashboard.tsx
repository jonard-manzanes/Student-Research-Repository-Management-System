
import { Link } from "react-router";

const stats = [
  { label: "Total users", value: "1,482" },
  { label: "Total manuscripts", value: "1,284" },
  { label: "Repository statistics", value: "92% active" },
  { label: "System activity", value: "Healthy" },
];

const items = [
  "Review system-wide user activity and role permissions.",
  "Check preservation integrity and QR verification records.",
  "Monitor archive health and backup completion status.",
];

export default function AdminDashboard() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Overview</p>
        <h1 className="text-3xl font-bold text-slate-900">Administrator dashboard</h1>
      </header>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{stat.label}</p>
            <p className="mt-3 text-lg font-semibold text-slate-900">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">System activity</h2>
          <ul className="mt-4 space-y-3 text-sm text-slate-600">
            {items.map((item) => (
              <li key={item} className="rounded-lg border border-slate-200 bg-slate-50 p-3">{item}</li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Operational links</h2>
          <div className="mt-4 space-y-3">
            <Link className="block rounded-md bg-emerald-700 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-emerald-800" to="/admin/users">
              Manage users
            </Link>
            <Link className="block rounded-md border border-slate-300 px-4 py-2.5 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50" to="/admin/settings">
              Review settings
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
