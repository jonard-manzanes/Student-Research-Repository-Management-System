import { NotificationMessage } from "../../components/Notifications";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { Button, Card, EmptyState } from "../../components/ui";
import { ResearchCard } from "../../components/public/RepositoryUI";
import { Breadcrumbs } from "../../components/Breadcrumbs";
import { RepositoryMetadata } from "../../components/student/RepositoryMetadata";
import { ManuscriptResearch } from "../../components/student/ManuscriptResearch";
import { publicResearch } from "./publicResearch";

export default function ResearchDetailsPage() {
  const { id } = useParams();
  const [copyStatus, setCopyStatus] = useState("");
  const [copyKind, setCopyKind] = useState<"success" | "error">("success");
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
    setCopyStatus("");
    try {
      await navigator.clipboard.writeText(citation);
      setCopyKind("success");
      setCopyStatus("Citation copied.");
    } catch {
      setCopyKind("error");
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
      <Breadcrumbs items={[{ label: "Research Repository", to: "/explore" }, { label: "Research Details" }]} />
      <div className="repository-detail-grid">
        <div className="repository-stack">
          <Card>
            <h1 className="repository-detail-title">{record.title}</h1>
            <RepositoryMetadata authors={record.authors} year={record.year} program={record.program} adviser={record.adviser} institutional={record.status === "Restricted"} />
          </Card>
          <Card>
            <div className="repository-section-heading">
              <h2>Abstract and keywords</h2>
            </div>
            <ManuscriptResearch repository abstract={record.abstract} keywords={JSON.stringify(record.keywords)} keywordTo={keyword => `/explore?q=${encodeURIComponent(keyword)}`} />
          </Card>
          <Card>
            <div className="repository-section-heading repository-between">
              <h2>Cite this research</h2>
              <Button onClick={copyCitation}>Copy citation</Button>
            </div>
            <p className="repository-citation">{citation}</p>
            {copyStatus && <NotificationMessage kind={copyKind} message={copyStatus} onDismiss={() => setCopyStatus("")} />}
          </Card>
        </div>
        <aside className="repository-stack">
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
            <h2>Related research</h2>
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
