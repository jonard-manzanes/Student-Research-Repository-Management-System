const notifications = [
  { title: "Adviser feedback posted", detail: "The revision request for your campus services manuscript is now visible." },
  { title: "Submission acknowledgement", detail: "Your latest manuscript version has been received by the repository workflow." },
  { title: "System reminder", detail: "One required action remains before final review completion." },
];

export default function Notification() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Notifications</p>
        <h1 className="text-3xl font-bold text-slate-900">Recent notifications</h1>
      </header>

      <div className="space-y-4">
        {notifications.map((item) => (
          <article key={item.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">{item.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{item.detail}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
