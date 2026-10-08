const checks = [
  { name: "Archived files", status: "Healthy" },
  { name: "PDF/A conversion", status: "In progress" },
  { name: "File integrity", status: "Verified" },
  { name: "Backup history", status: "Current" },
];

export default function Digital_Preservation() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Digital preservation</p>
        <h1 className="text-3xl font-bold text-slate-900">Archive integrity overview</h1>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        {checks.map((check) => (
          <div key={check.name} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{check.name}</p>
            <p className="mt-3 text-lg font-semibold text-slate-900">{check.status}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
