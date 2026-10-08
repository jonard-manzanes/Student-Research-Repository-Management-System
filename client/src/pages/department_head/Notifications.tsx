const notifications = [
  { title: "Final review pending", description: "Two manuscripts require department head approval before archival release." },
  { title: "Revision re-submission", description: "A student submitted updated metadata for a revised manuscript." },
  { title: "Adviser workload summary", description: "Two advisers are nearing their review capacity for this cycle." },
];

export default function HeadNotifications() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Notifications</p>
        <h1 className="text-3xl font-bold text-slate-900">Department notifications</h1>
      </header>

      <div className="space-y-4">
        {notifications.map((item) => (
          <article key={item.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">{item.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{item.description}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
