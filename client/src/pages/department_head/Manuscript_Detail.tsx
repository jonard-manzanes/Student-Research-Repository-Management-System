import { Link } from "react-router";

export default function HeadManuscriptDetail() {
  return (
    <div className="space-y-6">
      <Link className="text-sm font-medium text-emerald-700 hover:text-emerald-800" to="/head/manuscripts">← Back to manuscripts</Link>
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Final review</p>
        <h1 className="text-3xl font-bold text-slate-900">Institutional impact and community health systems</h1>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Student and adviser information</h2>
            <dl className="mt-4 grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
              <div><dt className="font-medium text-slate-800">Student</dt><dd>Jane Student</dd></div>
              <div><dt className="font-medium text-slate-800">Adviser</dt><dd>Prof. Lina Santos</dd></div>
              <div><dt className="font-medium text-slate-800">Program</dt><dd>BS Computer Science</dd></div>
              <div><dt className="font-medium text-slate-800">Department</dt><dd>College of Computing</dd></div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">AI research insights</h2>
            <p className="mt-3 text-sm text-slate-600">
              The manuscript demonstrates strong alignment with institutional digital transformation priorities and clear research impact on community programs.
            </p>
          </div>
        </section>

        <aside className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Decision actions</h2>
            <div className="mt-4 space-y-3">
              <button className="w-full rounded-md bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800" type="button">Final approve</button>
              <button className="w-full rounded-md border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" type="button">Return for revision</button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Similarity report</h2>
            <p className="mt-3 text-sm text-slate-600">Overall similarity: 8.4% · acceptable threshold</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
