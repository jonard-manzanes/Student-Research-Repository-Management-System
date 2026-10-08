

const history = [
  { title: "Campus services manuscript", decision: "Approved", date: "20 May 2026" },
  { title: "Energy impact study", decision: "Revision requested", date: "18 May 2026" },
  { title: "Community archive system", decision: "Approved", date: "09 May 2026" },
];

export default function Review_History() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Review history</p>
        <h1 className="text-3xl font-bold text-slate-900">Adviser review history</h1>
      </header>

      <div className="space-y-4">
        {history.map((item) => (
          <article key={item.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-slate-900">{item.title}</h2>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.decision === "Approved" ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}>{item.decision}</span>
            </div>
            <p className="mt-2 text-sm text-slate-600">Reviewed on {item.date}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
