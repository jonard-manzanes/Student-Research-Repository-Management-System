const records = [
  { name: "QR records", count: "1,640" },
  { name: "Verification status", count: "94% valid" },
  { name: "Superseded versions", count: "212" },
];

export default function QR_Verification() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">QR verification</p>
        <h1 className="text-3xl font-bold text-slate-900">QR validation management</h1>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        {records.map((record) => (
          <div key={record.name} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{record.name}</p>
            <p className="mt-3 text-2xl font-bold text-slate-900">{record.count}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
