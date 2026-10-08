import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { featuredResearch } from "./publicResearch";

const steps = [
  {
    number: "01",
    title: "Find the QR code",
    description: "Locate the verification code printed on the manuscript.",
    icon: (
      <>
        <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3z" />
        <path d="M14 14h3v3h-3zM19 14h2M19 18v3M14 20h2" />
      </>
    ),
  },
  {
    number: "02",
    title: "Scan or enter the code",
    description: "Open QR Verification and scan or type in the code.",
    icon: (
      <>
        <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
  },
  {
    number: "03",
    title: "See the verified record",
    description: "Confirm the manuscript matches its approved archive record.",
    icon: (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
  },
];

export default function PublicHomePage() {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedQuery = query.trim();
    navigate(trimmedQuery ? `/explore?q=${encodeURIComponent(trimmedQuery)}` : "/explore");
  }

  return (
    <div>
      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">
              Repository
            </p>
            <h1 className="mt-3 text-4xl font-bold leading-tight text-slate-900 sm:text-5xl">
              Find, read, and verify university research
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600">
              Explore university research and confirm that a printed manuscript is an authentic archived copy.
            </p>

            <form
              className="mx-auto mt-8 flex max-w-2xl flex-col gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm sm:flex-row"
              role="search"
              onSubmit={handleSearch}
            >
              <label className="sr-only" htmlFor="home-research-search">Search research</label>
              <div className="flex min-w-0 flex-1 items-center gap-3 px-3">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5 shrink-0 text-slate-400">
                  <circle cx="11" cy="11" r="7" />
                  <path strokeLinecap="round" d="m20 20-4-4" />
                </svg>
                <input
                  id="home-research-search"
                  className="h-12 w-full border-0 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:ring-0"
                  placeholder="Search by title, keyword, or department"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <button
                className="rounded-md bg-emerald-700 px-7 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
                type="submit"
              >
                Search
              </button>
            </form>
            <div className="mt-5 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-semibold">
              <Link className="text-emerald-800 hover:text-emerald-900" to="/explore">
                Explore research
              </Link>
              <Link className="text-emerald-800 hover:text-emerald-900" to="/verify">
                Verify a QR code
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-slate-50" aria-label="Repository statistics">
        <div className="mx-auto grid max-w-6xl grid-cols-1 divide-y divide-slate-200 px-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-6 lg:px-8">
          {[
            ["1,284", "Published works"],
            ["3,842", "Archived versions"],
            ["872", "Verified QR copies"],
          ].map(([value, label]) => (
            <div key={label} className="flex items-center justify-center gap-3 py-5 sm:py-6">
              <p className="text-2xl font-bold text-slate-900">{value}</p>
              <p className="text-sm text-slate-600">{label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">Discover</p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900">Featured / recent research</h2>
          </div>
          <Link className="text-sm font-semibold text-emerald-800 hover:text-emerald-900" to="/explore">
            Browse all
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {featuredResearch.map((record) => (
            <article key={record.id} className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                {record.department} · {record.year}
              </p>
              <h3 className="mt-3 text-lg font-semibold text-slate-900">{record.title}</h3>
              <p className="mt-2 line-clamp-2 flex-1 text-sm text-slate-600">{record.abstract}</p>
              <Link
                className="mt-5 inline-flex w-fit items-center justify-center rounded-md border border-emerald-600 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
                to={`/explore/${record.id}`}
              >
                View
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-5 rounded-xl border border-emerald-100 bg-emerald-50 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800">QR verification</p>
            <h2 className="mt-2 text-xl font-semibold text-slate-900">Have a printed manuscript?</h2>
            <p className="mt-1 text-sm text-slate-700">
              Scan or enter its code to confirm it&apos;s authentic.
            </p>
          </div>
          <Link
            className="inline-flex shrink-0 items-center justify-center rounded-md bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
            to="/verify"
          >
            Verify a QR code
          </Link>
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-8 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">Authenticity</p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900">How verification works</h2>
          </div>
          <div className="grid gap-8 md:grid-cols-3">
            {steps.map((step) => (
              <div key={step.number} className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-800">
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
                    {step.icon}
                  </svg>
                </div>
                <p className="mt-4 text-xs font-semibold tracking-[0.12em] text-emerald-700">{step.number}</p>
                <h3 className="mt-1 font-semibold text-slate-900">{step.title}</h3>
                <p className="mx-auto mt-2 max-w-xs text-sm text-slate-600">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
