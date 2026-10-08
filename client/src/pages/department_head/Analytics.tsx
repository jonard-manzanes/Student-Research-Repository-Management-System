

const metrics = [
  { label: "Research by program", value: "7 academic programs" },
  { label: "Research by year", value: "2026 cycle" },
  { label: "Research by department", value: "4 departments" },
  { label: "Research by domain", value: "12 domains" },
];

export default function Analytics() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Analytics</p>
        <h1 className="text-3xl font-bold text-slate-900">Department analytics</h1>
      </header>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{metric.label}</p>
            <p className="mt-3 text-lg font-semibold text-slate-900">{metric.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
