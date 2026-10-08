const policies = [
  "Only published and archived studies approved for public release are listed in the public repository.",
  "Draft manuscripts, confidential review remarks, and similarity reports remain restricted to authorized users.",
  "Public downloads are permitted only when the record is explicitly marked as public and approved for archive distribution.",
];

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">About</p>
        <h1 className="text-3xl font-bold text-slate-900">About the repository</h1>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-sm text-slate-600">
          This repository preserves and provides access to university-approved research output, while keeping sensitive review materials and student information restricted to authorized roles.
        </p>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Repository policies</h2>
        <ul className="mt-4 space-y-3 text-sm text-slate-600">
          {policies.map((policy) => (
            <li key={policy} className="flex gap-3">
              <span className="mt-1 h-2.5 w-2.5 rounded-full bg-emerald-600" aria-hidden="true" />
              <span>{policy}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
