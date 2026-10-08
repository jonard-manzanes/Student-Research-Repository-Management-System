import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Button, Card } from "../../components/ui";
import { ResearchCard } from "../../components/public/RepositoryUI";
import { featuredResearch, publicResearch } from "./publicResearch";

export default function PublicHomePage() {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  function search(event: FormEvent) {
    event.preventDefault();
    navigate(
      `/explore${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`,
    );
  }
  return (
    <div className="repository-container repository-page">
      <Card className="repository-hero">
        <div className="repository-hero-copy">
          <p className="repository-eyebrow">University research repository</p>
          <h1>
            Ideas worth exploring.
            <br />
            Research worth sharing.
          </h1>
          <p>
            Discover student research across disciplines. Explore abstracts,
            meet the authors, and find inspiration for your next study.
          </p>
          <form
            role="search"
            onSubmit={search}
            className="repository-home-search"
          >
            <div className="repository-field">
              <label htmlFor="home-query">
                Search by title, author, or keywords
              </label>
              <input
                id="home-query"
                type="search"
                placeholder="What would you like to discover?"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <Button variant="primary" type="submit">
              Search research
            </Button>
          </form>
          <div className="repository-topics">
            <span>Explore topics:</span>
            {["sustainability", "learning", "community"].map((topic) => (
              <Link key={topic} to={`/explore?q=${topic}`}>
                {topic}
              </Link>
            ))}
          </div>
        </div>
        <aside className="repository-hero-note">
          <span className="repository-book" aria-hidden="true">
            R
          </span>
          <h2>A home for academic discovery</h2>
          <p>
            Preserving knowledge and connecting ideas across our university
            community.
          </p>
          <Link className="button button-secondary" to="/about">
            About the repository →
          </Link>
        </aside>
      </Card>
      <div
        className="repository-stats"
        aria-label="Sample repository statistics"
      >
        {[
          [publicResearch.length, "Sample manuscripts"],
          [
            new Set(publicResearch.map((record) => record.department)).size,
            "Departments",
          ],
          ["2024–2026", "Research years"],
        ].map(([value, label]) => (
          <Card key={label}>
            <strong>{value}</strong>
            <span>{label}</span>
          </Card>
        ))}
      </div>
      <section>
        <div className="repository-section-heading repository-between">
          <div>
            <p className="repository-eyebrow">Discover</p>
            <h2>Featured research</h2>
            <p>A selection of ideas from our research community.</p>
          </div>
          <Link className="button button-secondary" to="/explore">
            Browse all research →
          </Link>
        </div>
        <div className="repository-grid">
          {featuredResearch.map((record) => (
            <ResearchCard key={record.id} record={record} />
          ))}
        </div>
      </section>
      <Card className="repository-callout">
        <div>
          <p className="repository-eyebrow">Manuscript verification</p>
          <h2>Have a printed research manuscript?</h2>
          <p>
            Enter its verification code to look up the corresponding sample
            archive record.
          </p>
        </div>
        <Link className="button button-primary" to="/verify">
          Verify a code →
        </Link>
      </Card>
    </div>
  );
}
