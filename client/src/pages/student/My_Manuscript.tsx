import { Link } from "react-router";

const manuscripts = [
  { id: 1, title: "AI-assisted modeling for campus services", status: "In review", version: "v3" },
  { id: 2, title: "Sustainable microgrid innovations", status: "For revision", version: "v2" },
  { id: 3, title: "Community-based digital archive", status: "Approved", version: "v1" },
];

const tabs = ["All manuscripts", "Drafts", "In review", "For revision", "Approved", "Archived"];

export default function My_Manuscript() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">My manuscripts</p>
        <h1 className="text-3xl font-bold text-slate-900">Manuscript tracking</h1>
      </header>

      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab}
            className={tab === "All manuscripts" ? "rounded-full bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white" : "rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"}
            type="button"
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="grid gap-4">
        {manuscripts.map((manuscript) => (
          <article key={manuscript.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{manuscript.title}</h2>
                <p className="text-sm text-slate-600">{manuscript.version}</p>
              </div>
              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{manuscript.status}</span>
            </div>
            <div className="mt-4 flex gap-3">
              <Link className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800" to={`/student/manuscripts/${manuscript.id}`}>
                Open details
              </Link>
              <Link className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" to="/student/submit">
                Submit revision
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
