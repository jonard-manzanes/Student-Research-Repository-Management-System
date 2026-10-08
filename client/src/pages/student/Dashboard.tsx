import { Link } from "react-router";

const overview = [
  { label: "Submission status", value: "Awaiting adviser review" },
  { label: "Workflow stage", value: "Initial review" },
  { label: "Required actions", value: "2 items" },
  { label: "Recent notifications", value: "3 unread" },
];

const actions = [
  "Complete the revised abstract summary for the AI modeling manuscript.",
  "Upload the final PDF version before the review deadline.",
];

const notifications = [
  { title: "Adviser feedback received", detail: "Revision notes were posted for the campus services manuscript." },
  { title: "Document review update", detail: "Your manuscript was moved to the adviser review queue." },
];

export default function StudentDashboard() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Overview</p>
        <h1 className="text-3xl font-bold text-slate-900">Student dashboard</h1>
      </header>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {overview.map((item) => (
          <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{item.label}</p>
            <p className="mt-3 text-lg font-semibold text-slate-900">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Required actions</h2>
            <Link className="text-sm font-semibold text-emerald-700" to="/student/manuscripts">Open manuscripts</Link>
          </div>
          <ul className="space-y-3 text-sm text-slate-600">
            {actions.map((action) => (
              <li key={action} className="rounded-lg border border-slate-200 bg-slate-50 p-3">{action}</li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Recent notifications</h2>
          <div className="mt-4 space-y-3">
            {notifications.map((item) => (
              <div key={item.title} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="font-medium text-slate-900">{item.title}</p>
                <p className="mt-1 text-sm text-slate-600">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
