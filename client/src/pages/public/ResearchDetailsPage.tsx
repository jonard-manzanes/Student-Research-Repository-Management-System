import { useState } from "react";
import { Link, useParams } from "react-router";
import { Button, Card, EmptyState } from "../../components/ui";
import { ResearchCard } from "../../components/public/RepositoryUI";
import { publicResearch } from "./publicResearch";

export default function ResearchDetailsPage() {
  const { id } = useParams();
  const [copyStatus, setCopyStatus] = useState("");
  const record = publicResearch.find((item) => item.id === id);
  if (!record)
    return (
      <div className="repository-container repository-page">
        <Card>
          <EmptyState
            title="Manuscript not found"
            description="This sample record is unavailable. Browse the repository to find another study."
            action={
              <Link className="button button-primary" to="/explore">
                Browse research
              </Link>
            }
          />
        </Card>
      </div>
    );
  const citation = `${record.authors.join(", ")} (${record.year}). ${record.title}. University Research Repository.`;
  async function copyCitation() {
    try {
      await navigator.clipboard.writeText(citation);
      setCopyStatus("Citation copied.");
    } catch {
      setCopyStatus("Copy unavailable. Select and copy the citation below.");
    }
  }
  const related = publicResearch
    .filter(
      (item) => item.id !== record.id && item.department === record.department,
    )
    .slice(0, 3);
  return (
    <div className="repository-container repository-page">
      <Link className="repository-back" to="/explore">
        ← Back to research
      </Link>
      <div className="repository-detail-grid">
        <div className="repository-stack">
          <Card>
            <p className="repository-eyebrow">
              {record.department} · {record.year}
            </p>
            <h1 className="repository-detail-title">{record.title}</h1>
            <p className="repository-authors">{record.authors.join(" · ")}</p>
            <div className="repository-tags">
              <span>{record.category}</span>
              <span>
                {record.status === "Public" ? "Public access" : "Abstract only"}
              </span>
            </div>
          </Card>
          <Card>
            <div className="repository-section-heading">
              <span className="submit-section-step">01</span>
              <div>
                <h2>Abstract</h2>
                <p>Purpose, methods, and findings</p>
              </div>
            </div>
            <p className="repository-abstract">{record.abstract}</p>
            <h3 className="repository-subheading">Keywords</h3>
            <div className="repository-tags">
              {record.keywords.map((keyword) => (
                <Link
                  key={keyword}
                  to={`/explore?q=${encodeURIComponent(keyword)}`}
                >
                  {keyword}
                </Link>
              ))}
            </div>
          </Card>
          <Card>
            <div className="repository-section-heading repository-between">
              <h2>Cite this research</h2>
              <Button onClick={copyCitation}>Copy citation</Button>
            </div>
            <p className="repository-citation">{citation}</p>
            <p role="status">{copyStatus}</p>
          </Card>
        </div>
        <aside className="repository-stack">
          <Card>
            <h2>Manuscript information</h2>
            <dl className="repository-metadata">
              {[
                ["Department", record.department],
                ["Program", record.program],
                ["Publication year", record.year],
                ["Research type", record.category],
                ["Adviser", record.adviser],
                ["Length", `${record.pages} pages`],
                ["Record code", record.verificationCode],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card className="repository-access-note">
            <h2>
              {record.status === "Restricted"
                ? "Limited access"
                : "Reading this manuscript"}
            </h2>
            <p>
              {record.status === "Restricted"
                ? "Only the abstract and public metadata are available for this sample record."
                : "This is a sample research record. Full manuscript files will be available when the repository is connected."}
            </p>
            <Link
              className="button button-secondary"
              to={`/verify?code=${record.verificationCode}`}
            >
              Look up verification code
            </Link>
          </Card>
        </aside>
      </div>
      {related.length > 0 && (
        <section>
          <div className="repository-section-heading">
            <h2>More from {record.department}</h2>
          </div>
          <div className="repository-grid">
            {related.map((item) => (
              <ResearchCard key={item.id} record={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
