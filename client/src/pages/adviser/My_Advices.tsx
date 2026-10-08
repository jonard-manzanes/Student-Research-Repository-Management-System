

import { Link } from "react-router";

const advisees = [
  { name: "Jane Student", manuscript: "AI-assisted modeling for campus services", status: "In review" },
  { name: "Noah Santos", manuscript: "Sustainable microgrid innovations", status: "Revision requested" },
  { name: "Claire Lim", manuscript: "Community health systems study", status: "Approved" },
];

export default function My_Advices() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">My advisees</p>
        <h1 className="text-3xl font-bold text-slate-900">Student list</h1>
      </header>

      <div className="grid gap-4">
        {advisees.map((student) => (
          <article key={student.name} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{student.name}</h2>
                <p className="text-sm text-slate-600">{student.manuscript}</p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${student.status === "Approved" ? "bg-success-soft text-success" : student.status === "Revision requested" ? "bg-warning-soft text-warning" : "bg-accent-soft text-secondary"}`}>{student.status}</span>
            </div>
            <div className="mt-4">
              <Link className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" to="/adviser/reviews">
                View manuscript
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
