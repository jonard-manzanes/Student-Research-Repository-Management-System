

const users = [
  { role: "Students", count: "852" },
  { role: "Advisers", count: "64" },
  { role: "Department heads", count: "12" },
  { role: "Administrators", count: "8" },
];

export default function User_Management() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">User management</p>
        <h1 className="text-3xl font-bold text-slate-900">Account roles and permissions</h1>
      </header>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {users.map((user) => (
          <div key={user.role} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{user.role}</p>
            <p className="mt-3 text-2xl font-bold text-slate-900">{user.count}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
