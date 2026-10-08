import type { ReactNode } from "react";
import { Link } from "react-router";
import { Card } from "../ui";
import type { PublicResearchRecord } from "../../types/publicResearch";

export function PageHeading({
  label,
  title,
  children,
}: {
  label: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="repository-heading">
      <p className="repository-eyebrow">{label}</p>
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  );
}

export function ResearchCard({ record }: { record: PublicResearchRecord }) {
  return (
    <Card className="repository-research-card">
      <div className="repository-row">
        <span className="repository-eyebrow">
          {record.department} · {record.year}
        </span>
        <span
          className={`repository-badge ${record.status === "Restricted" ? "repository-badge-restricted" : ""}`}
        >
          {record.status === "Public" ? "Public access" : "Abstract only"}
        </span>
      </div>
      <h2>
        <Link to={`/explore/${record.id}`}>{record.title}</Link>
      </h2>
      <p className="repository-authors">{record.authors.join(" · ")}</p>
      <p className="repository-program">{record.program}</p>
      <p className="repository-preview">{record.abstract}</p>
      <div className="repository-tags">
        {record.keywords.map((keyword) => (
          <Link key={keyword} to={`/explore?q=${encodeURIComponent(keyword)}`}>
            {keyword}
          </Link>
        ))}
      </div>
      <footer className="repository-card-footer">
        <span>{record.category}</span>
        <Link className="button button-secondary" to={`/explore/${record.id}`}>
          View details <span aria-hidden="true">→</span>
        </Link>
      </footer>
    </Card>
  );
}
