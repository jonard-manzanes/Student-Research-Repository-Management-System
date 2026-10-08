export default function HeadProfile() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">My profile</p>
        <h1 className="text-3xl font-bold text-slate-900">Department head profile</h1>
      </header>

      <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-lg font-bold text-emerald-800">AA</div>
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Asst. Dean Aria Alvarez</h2>
              <p className="text-sm text-slate-600">Department head · Research and academic programs</p>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Review oversight</h2>
          <dl className="mt-4 grid gap-4 text-sm text-slate-600 sm:grid-cols-2">
            <div><dt className="font-medium text-slate-800">Programs</dt><dd>7 departments</dd></div>
            <div><dt className="font-medium text-slate-800">Final reviews</dt><dd>12 active</dd></div>
            <div><dt className="font-medium text-slate-800">Approved</dt><dd>94 manuscripts</dd></div>
            <div><dt className="font-medium text-slate-800">Adviser workload</dt><dd>Moderate</dd></div>
          </dl>
        </section>
      </div>
    </div>
  );
}
