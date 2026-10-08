import { Link, Navigate, useParams } from "react-router";
import { publicResearch } from "./publicResearch";

export default function ResearchDetailsPage() {
  const { id } = useParams();
  const record = publicResearch.find((item) => item.id === id);

  if (!record) return <Navigate to="/explore" replace />;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <Link className="text-sm font-semibold text-emerald-800 hover:text-emerald-900" to="/explore">
        ← Back to Explore Research
      </Link>
      <article className="mt-6 max-w-3xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
          {record.department} · {record.year}
        </p>
        <h1 className="mt-3 text-3xl font-bold text-slate-900">{record.title}</h1>
        <span className="mt-4 inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
          {record.status}
        </span>
        <section className="mt-8">
          <h2 className="text-lg font-semibold text-slate-900">Abstract</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{record.abstract}</p>
        </section>
      </article>
    </div>
  );
}
