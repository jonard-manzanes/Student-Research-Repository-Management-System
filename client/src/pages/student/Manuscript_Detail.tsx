import { Link } from "react-router";

export default function Manuscript_Detail() {
  return (
    <div className="space-y-6">
      <Link className="text-sm font-medium text-emerald-700 hover:text-emerald-800" to="/student/manuscripts">← Back to manuscripts</Link>

      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Manuscript detail</p>
        <h1 className="text-3xl font-bold text-slate-900">AI-assisted modeling for campus services</h1>
      </header>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <section className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Manuscript information</h2>
            <dl className="mt-4 grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
              <div><dt className="font-medium text-slate-800">Status</dt><dd>In review</dd></div>
              <div><dt className="font-medium text-slate-800">Version</dt><dd>v3</dd></div>
              <div><dt className="font-medium text-slate-800">Submitted</dt><dd>May 14, 2026</dd></div>
              <div><dt className="font-medium text-slate-800">Adviser</dt><dd>Prof. Lina Santos</dd></div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Submission status timeline</h2>
            <ol className="mt-4 space-y-3 text-sm text-slate-600">
              <li className="border-l-2 border-emerald-200 pl-3">Submission received</li>
              <li className="border-l-2 border-emerald-200 pl-3">Initial screening complete</li>
              <li className="border-l-2 border-emerald-200 pl-3">Adviser review in progress</li>
            </ol>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">AI abstract summary</h2>
            <p className="mt-3 text-sm text-slate-600">
              This manuscript presents a practical model for integrating AI-supported service forecasting into campus operations and resource planning.
            </p>
          </div>
        </section>

        <aside className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Actions</h2>
            <div className="mt-4 space-y-3">
              <a className="inline-flex w-full justify-center rounded-md bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800" href="#">Download PDF</a>
              <button className="w-full rounded-md border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" type="button">Submit revision</button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Review remarks</h2>
            <p className="mt-3 text-sm text-slate-600">The adviser requested a clearer methodology section and improved relation to the latest campus data sources.</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Version history</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>v3 · Submitted for adviser review</li>
              <li>v2 · Revision requested</li>
              <li>v1 · Initial submission</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
