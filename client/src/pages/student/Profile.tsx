export default function StudentProfile() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">My profile</p>
        <h1 className="text-3xl font-bold text-slate-900">Student profile</h1>
      </header>

      <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-lg font-bold text-emerald-800">JS</div>
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Jane Student</h2>
              <p className="text-sm text-slate-600">Computer Science · 2026</p>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Profile details</h2>
          <dl className="mt-4 grid gap-4 text-sm text-slate-600 sm:grid-cols-2">
            <div><dt className="font-medium text-slate-800">Student ID</dt><dd>2026-1182</dd></div>
            <div><dt className="font-medium text-slate-800">Program</dt><dd>BS Computer Science</dd></div>
            <div><dt className="font-medium text-slate-800">Department</dt><dd>College of Computing</dd></div>
            <div><dt className="font-medium text-slate-800">Adviser</dt><dd>Prof. Lina Santos</dd></div>
          </dl>
        </section>
      </div>
    </div>
  );
}
