const reviews = [
  { title: "Institutional impact and community health systems", status: "Ready for final review" },
  { title: "Learning analytics for retention forecasting", status: "Awaiting adviser remarks" },
];

export default function Final_Review() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Final review</p>
        <h1 className="text-3xl font-bold text-slate-900">Pending final approvals</h1>
      </header>

      <div className="space-y-4">
        {reviews.map((item) => (
          <article key={item.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">{item.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{item.status}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
