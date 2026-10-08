import { Link } from "react-router";

const stats = [
  { label: "Research overview", value: "24 active tracks" },
  { label: "Pending final reviews", value: "12" },
  { label: "Research output", value: "94 approved" },
  { label: "Adviser workload", value: "Moderate" },
];

const items = [
  "Review the final approval queue and resolve pending department decisions.",
  "Check research output across programs and departments for accreditation reporting.",
  "Monitor adviser workload and review completion across assigned students.",
];

export default function HeadDashboard() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Overview</p>
        <h1 className="text-3xl font-bold text-slate-900">Department head dashboard</h1>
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
          <h2 className="text-lg font-semibold text-slate-900">Department priorities</h2>
          <ul className="mt-4 space-y-3 text-sm text-slate-600">
            {items.map((item) => (
              <li key={item} className="rounded-lg border border-slate-200 bg-slate-50 p-3">{item}</li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Quick access</h2>
          <div className="mt-4 space-y-3">
            <Link className="block rounded-md bg-emerald-700 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-emerald-800" to="/head/manuscripts">
              Open department manuscripts
            </Link>
            <Link className="block rounded-md border border-slate-300 px-4 py-2.5 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50" to="/head/analytics">
              Review analytics
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
