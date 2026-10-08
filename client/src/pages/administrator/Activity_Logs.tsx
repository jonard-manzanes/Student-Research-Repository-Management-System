

const logs = [
  { title: "Manuscript approval", detail: "Department head approved a final manuscript for archive release." },
  { title: "Submission activity", detail: "A student uploaded a revised manuscript version to the workflow." },
  { title: "System event", detail: "A backup job completed successfully for repository records." },
];

export default function Activity_Logs() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Activity logs</p>
        <h1 className="text-3xl font-bold text-slate-900">System activity</h1>
      </header>

      <div className="space-y-4">
        {logs.map((log) => (
          <article key={log.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">{log.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{log.detail}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
