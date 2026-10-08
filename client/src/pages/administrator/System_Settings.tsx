

const settings = [
  { title: "Role-based permissions", detail: "Review and align permission rules for role access." },
  { title: "Metadata configuration", detail: "Manage custom metadata and repository input fields." },
  { title: "Notification settings", detail: "Configure user and system notifications without changing backend logic." },
  { title: "Security settings", detail: "Review authentication and session safety controls." },
  { title: "Backup settings", detail: "Monitor archive backup availability and retention settings." },
];

export default function System_Settings() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">System settings</p>
        <h1 className="text-3xl font-bold text-slate-900">Repository configuration</h1>
      </header>

      <div className="space-y-4">
        {settings.map((setting) => (
          <article key={setting.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">{setting.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{setting.detail}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
