import { useMemo, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { publicResearch } from "./publicResearch";

export default function ExploreResearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const matchingResearch = useMemo(() => {
    const normalizedQuery = initialQuery.trim().toLowerCase();
    if (!normalizedQuery) return publicResearch;

    return publicResearch.filter((record) =>
      [record.title, record.department, record.abstract, String(record.year)]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [initialQuery]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submittedQuery = new FormData(event.currentTarget).get("q");
    const trimmedQuery = typeof submittedQuery === "string" ? submittedQuery.trim() : "";
    setSearchParams(trimmedQuery ? { q: trimmedQuery } : {});
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Explore research</p>
        <h1 className="text-3xl font-bold text-slate-900">Browse public research</h1>
        <p className="max-w-2xl text-sm text-slate-600">
          Search university research records by title, department, year, or topic.
        </p>
      </header>

      <form
        className="mt-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row"
        role="search"
        onSubmit={handleSearch}
      >
        <label className="sr-only" htmlFor="explore-research-search">Search repository</label>
        <input
          id="explore-research-search"
          key={initialQuery}
          name="q"
          className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-500 sm:flex-1"
          placeholder="Search by keyword, project title, or department"
          defaultValue={initialQuery}
        />
        <button
          className="rounded-md bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          type="submit"
        >
          Search
        </button>
      </form>

      <div className="mt-6 flex items-center justify-between">
        <p className="text-sm text-slate-600" aria-live="polite">
          {matchingResearch.length} {matchingResearch.length === 1 ? "record" : "records"}
          {initialQuery ? ` matching “${initialQuery}”` : ""}
        </p>
      </div>

      {matchingResearch.length > 0 ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {matchingResearch.map((record) => (
            <article key={record.id} className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                    {record.department} · {record.year}
                  </p>
                  <h2 className="mt-2 text-lg font-semibold text-slate-900">{record.title}</h2>
                </div>
                <span className="inline-flex shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  {record.status}
                </span>
              </div>
              <p className="mt-3 flex-1 text-sm text-slate-600">{record.abstract}</p>
              <Link
                className="mt-5 inline-flex w-fit items-center justify-center rounded-md border border-emerald-600 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
                to={`/explore/${record.id}`}
              >
                View details
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h2 className="font-semibold text-slate-900">No research found</h2>
          <p className="mt-2 text-sm text-slate-600">Try another title, department, keyword, or year.</p>
        </div>
      )}
    </div>
  );
}
