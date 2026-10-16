import { BookOpen } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { PublicPageHeader, PublicPagination } from "../../components/public/RepositoryUI";
import { ResearchResultList } from "../../components/public/ResearchResultItem";
import { usePublicRepository } from "../../contexts/PublicRepositoryContext";
import type { PublicResearchQuery } from "../../types/publicResearch";
import { clampPage, pageCount, pageSlice, resultSummary } from "../../utils/publicResearch";

const fieldKeys = ["title", "author", "keywords", "topic", "department", "program", "yearFrom", "yearTo"] as const;
type Fields = Record<(typeof fieldKeys)[number], string>;
const emptyFields = Object.fromEntries(fieldKeys.map(key => [key, ""])) as Fields;

const textFields: { key: "title" | "author" | "keywords" | "topic"; label: string; placeholder: string }[] = [
  { key: "title", label: "Research title", placeholder: "Words in the title" },
  { key: "author", label: "Author", placeholder: "Author name" },
  { key: "keywords", label: "Keywords", placeholder: "e.g. solar irrigation" },
  { key: "topic", label: "Abstract or topic", placeholder: "Words in the abstract" },
];

export default function AdvancedSearchPage() {
  const { getPublicFilterOptions, searchPublicResearch } = usePublicRepository();
  const [params, setParams] = useSearchParams();
  const [fields, setFields] = useState<Fields>(() => ({ ...emptyFields, ...Object.fromEntries(fieldKeys.map(key => [key, params.get(key) ?? ""])) }));
  const options = getPublicFilterOptions(fields.department);
  const submitted = fieldKeys.some(key => params.get(key));
  const query: PublicResearchQuery = Object.fromEntries(fieldKeys.map(key => [key, params.get(key) ?? ""]));
  const results = submitted ? searchPublicResearch(query) : [];
  const pages = pageCount(results.length);
  const page = clampPage(params.get("page"), pages);

  const set = (key: keyof Fields, value: string) => setFields(current => ({ ...current, [key]: value, ...(key === "department" ? { program: "" } : {}) }));
  function search(event: FormEvent) {
    event.preventDefault();
    const next = new URLSearchParams();
    fieldKeys.forEach(key => { if (fields[key].trim()) next.set(key, fields[key].trim()); });
    setParams(next);
  }
  function clear() {
    setFields(emptyFields);
    setParams({});
  }
  function changePage(value: number) {
    const next = new URLSearchParams(params);
    next.set("page", String(value));
    setParams(next);
    document.getElementById("advanced-results")?.scrollIntoView({ block: "start" });
  }

  return <div className="public-container public-page">
    <PublicPageHeader title="Advanced Search" description="Search specific fields to find research records precisely." />
    <form className="public-advanced-form" role="search" onSubmit={search}>
      {textFields.map(field => <div key={field.key} className="public-field">
        <label htmlFor={"advanced-" + field.key}>{field.label}</label>
        <input id={"advanced-" + field.key} type="search" placeholder={field.placeholder} value={fields[field.key]} onChange={event => set(field.key, event.target.value)} />
      </div>)}
      <div className="public-field">
        <label htmlFor="advanced-department">Department</label>
        <select id="advanced-department" value={fields.department} onChange={event => set("department", event.target.value)}>
          <option value="">All departments</option>
          {options.departments.map(value => <option key={value}>{value}</option>)}
        </select>
      </div>
      <div className="public-field">
        <label htmlFor="advanced-program">Program</label>
        <select id="advanced-program" value={fields.program} onChange={event => set("program", event.target.value)}>
          <option value="">All programs</option>
          {options.programs.map(value => <option key={value}>{value}</option>)}
        </select>
      </div>
      <fieldset className="public-field public-year-range">
        <legend>Research year</legend>
        <div>
          <label htmlFor="advanced-year-from" className="sr-only">From year</label>
          <select id="advanced-year-from" value={fields.yearFrom} onChange={event => set("yearFrom", event.target.value)}>
            <option value="">From any year</option>
            {[...options.years].reverse().map(value => <option key={value} value={value}>{value}</option>)}
          </select>
          <span aria-hidden="true">to</span>
          <label htmlFor="advanced-year-to" className="sr-only">To year</label>
          <select id="advanced-year-to" value={fields.yearTo} onChange={event => set("yearTo", event.target.value)}>
            <option value="">Any later year</option>
            {options.years.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
      </fieldset>
      <div className="public-form-actions">
        <button type="button" className="public-button" onClick={clear}>Clear Filters</button>
        <button type="submit" className="public-button public-button-primary">Search Research</button>
      </div>
    </form>

    {submitted && <section aria-labelledby="advanced-results">
      <div className="public-results-bar">
        <h2 id="advanced-results" className="public-results-heading">Search results</h2>
        <p role="status">{resultSummary(page, results.length)}</p>
      </div>
      {results.length
        ? <ResearchResultList label="Advanced search results" records={pageSlice(results, page)} />
        : <div className="public-empty"><BookOpen className="public-empty-icon" size={36} strokeWidth={1.5} aria-hidden="true" /><h3>No research matches all fields</h3><p>Remove a field or widen the year range. You can also <Link to="/explore">browse all research</Link>.</p></div>}
      <PublicPagination page={page} pages={pages} onPage={changePage} />
    </section>}
  </div>;
}
