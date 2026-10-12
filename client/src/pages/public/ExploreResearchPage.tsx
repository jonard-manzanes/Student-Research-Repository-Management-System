import { useSearchParams } from "react-router";
import { Button, Card, EmptyState } from "../../components/ui";
import {
  PageHeading,
  ResearchCard,
} from "../../components/public/RepositoryUI";
import { publicResearch } from "./publicResearch";

const pageSize = 6;
const filters = ["department", "program", "year", "category"] as const;

export default function ExploreResearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const sort = params.get("sort") ?? "newest";
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "department") next.delete("program");
    next.delete("page");
    setParams(next, { replace: true });
  }
  const matching = publicResearch
    .filter((record) => {
      const text = [
        record.title,
        ...record.authors,
        ...record.keywords,
        record.abstract,
        record.department,
        record.program,
      ]
        .join(" ")
        .toLowerCase();
      return (
        query
          .trim()
          .toLowerCase()
          .split(/\s+/)
          .every((term) => text.includes(term)) &&
        filters.every(
          (key) => !params.get(key) || String(record[key]) === params.get(key),
        )
      );
    })
    .sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title)
        : sort === "oldest"
          ? a.year - b.year || a.title.localeCompare(b.title)
          : b.year - a.year || a.title.localeCompare(b.title),
    );
  const pages = Math.max(1, Math.ceil(matching.length / pageSize));
  const requestedPage = Number(params.get("page") ?? 1);
  const page = Number.isInteger(requestedPage)
    ? Math.max(1, Math.min(pages, requestedPage))
    : 1;
  const visible = matching.slice((page - 1) * pageSize, page * pageSize);
  function changePage(value: number) {
    const next = new URLSearchParams(params);
    next.set("page", String(value));
    setParams(next);
    document
      .getElementById("repository-results")
      ?.scrollIntoView({ block: "start" });
  }
  return (
    <div className="repository-container repository-page">
      <PageHeading
        label="Explore research"
        title="Discover university research"
      >
        Browse manuscripts, explore ideas, and find your next reference.
      </PageHeading>
      <Card className="repository-search-panel">
        <div className="repository-section-heading">
          <span className="submit-section-step">01</span>
          <div>
            <h2>Search the repository</h2>
            <p>
              Search by title, author, or keywords. Results update as you type.
            </p>
          </div>
        </div>
        <div role="search" className="repository-field">
          <label htmlFor="repository-query">Search manuscripts</label>
          <input
            id="repository-query"
            type="search"
            placeholder="Try energy, Maria Santos, or learning analytics"
            value={query}
            onChange={(event) => update("q", event.target.value)}
          />
        </div>
        <div className="repository-filter-grid">
          {filters.map((key) => {
            const options = [
              ...new Set(
                publicResearch
                  .filter(
                    (record) =>
                      key !== "program" ||
                      !params.get("department") ||
                      record.department === params.get("department"),
                  )
                  .map((record) => String(record[key])),
              ),
            ].sort((a, b) =>
              key === "year" ? Number(b) - Number(a) : a.localeCompare(b),
            );
            return (
              <div className="repository-field" key={key}>
                <label htmlFor={`filter-${key}`}>
                  {key === "category"
                    ? "Research type"
                    : key[0].toUpperCase() + key.slice(1)}
                </label>
                <select
                  id={`filter-${key}`}
                  value={params.get(key) ?? ""}
                  onChange={(event) => update(key, event.target.value)}
                >
                  <option value="">
                    All {key === "category" ? "research types" : `${key}s`}
                  </option>
                  {options.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
        {(query || filters.some((key) => params.get(key))) && (
          <div className="repository-filter-summary">
            <span>Search and filters applied</span>
            <Button
              variant="quiet"
              onClick={() => setParams(sort !== "newest" ? { sort } : {})}
            >
              Clear search & filters
            </Button>
          </div>
        )}
      </Card>
      <div className="result-count-group">
<div id="repository-results" className="repository-results-heading">
        <p role="status">
          {matching.length
            ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, matching.length)} of ${matching.length} manuscripts`
            : "0 manuscripts"}
        </p>
        <div className="repository-field repository-sort">
          <label htmlFor="repository-sort">Sort by</label>
          <select
            id="repository-sort"
            value={sort}
            onChange={(event) => update("sort", event.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="title">Title A–Z</option>
          </select>
        </div>
      </div>
      {visible.length ? (
        <div className="repository-grid">
          {visible.map((record) => (
            <ResearchCard key={record.id} record={record} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            title="No manuscripts found"
            description="Try a broader search or clear a filter to discover more research."
            action={<Button onClick={() => setParams({})}>Reset search</Button>}
          />
        </Card>
      )}
      </div>
{pages > 1 && (
        <nav className="repository-pagination" aria-label="Research pagination">
          <Button disabled={page === 1} onClick={() => changePage(page - 1)}>
            Previous
          </Button>
          <div>
            {Array.from({ length: pages }, (_, index) => (
              <Button
                key={index}
                variant={page === index + 1 ? "primary" : "quiet"}
                aria-label={`Page ${index + 1}`}
                aria-current={page === index + 1 ? "page" : undefined}
                onClick={() => changePage(index + 1)}
              >
                {index + 1}
              </Button>
            ))}
          </div>
          <Button
            disabled={page === pages}
            onClick={() => changePage(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}
