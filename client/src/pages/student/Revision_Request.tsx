const revisions = [
  { title: "Campus services manuscript", due: "Due: 15 Jun 2026", note: "Clarify the methodology and fix the abstract summary." },
  { title: "Community health model", due: "Due: 18 Jun 2026", note: "Strengthen the literature review and add supporting data references." },
];

export default function Revision_Request() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Revision requests</p>
        <h1 className="text-3xl font-bold text-slate-900">Requested revisions</h1>
      </header>

      <div className="space-y-4">
        {revisions.map((item) => (
          <article key={item.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-slate-900">{item.title}</h2>
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">{item.due}</span>
            </div>
            <p className="mt-3 text-sm text-slate-600">{item.note}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
