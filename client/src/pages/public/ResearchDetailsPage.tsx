import { useState } from "react";
import { Link, useParams } from "react-router";
import { FileText } from "lucide-react";
import { NotificationMessage } from "../../components/Notifications";
import { PublicPageHeader } from "../../components/public/RepositoryUI";
import { ResearchResultList } from "../../components/public/ResearchResultItem";
import { usePublicRepository } from "../../contexts/PublicRepositoryContext";
import { researchCitation } from "../../utils/publicResearch";


export default function ResearchDetailsPage() {
  const { getPublicResearch, getRelatedResearch } = usePublicRepository();
  const { id } = useParams();
  const [copy, setCopy] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const record = getPublicResearch(id);

  if (!record) return <div className="public-container public-page">
    <PublicPageHeader title="Research record not found" breadcrumbs={[{ label: "Home", to: "/" }, { label: "Browse Research", to: "/explore" }, { label: "Research Details" }]}
      description="This record is not available in the public repository. It may have been moved, or the link may be incorrect." />
    <p><Link className="public-text-link" to="/explore">Browse research</Link></p>
  </div>;

  const citation = researchCitation(record);
  const related = getRelatedResearch(record);
  async function copyCitation() {
    try {
      await navigator.clipboard.writeText(citation);
      setCopy({ kind: "success", message: "Citation copied." });
    } catch {
      setCopy({ kind: "error", message: "Copy unavailable. Select and copy the citation text instead." });
    }
  }

  return <div className="public-container public-page">
    <PublicPageHeader title={record.title} breadcrumbs={[{ label: "Home", to: "/" }, { label: "Browse Research", to: "/explore" }, { label: "Research Details" }]}>
      <p className="public-record-authors">{record.authors.join(", ")}</p>
      <p className="public-record-meta">{record.department} · {record.program} · {record.year ?? "Year not recorded"}</p>
      {record.adviser && <p className="public-record-meta">{record.historical ? 'Original adviser' : 'Adviser'}: {record.adviser}</p>}
      {record.historical && record.headName && <p className="public-record-meta">Original department head: {record.headName}</p>}
      {record.historical && <p className="public-record-note">Archived historical record. Imported with its original contributors; not approved through the current student review workflow.</p>}
      {record.historical && record.verificationCode && <Link className="public-text-link" to={`/verify?code=${encodeURIComponent(record.verificationCode)}`}>Verify archived record</Link>}
    </PublicPageHeader>

    <div className="public-detail-grid">
      <div className="public-detail-main">
        <section className="public-detail-section" aria-labelledby="abstract-title">
          <h2 id="abstract-title">Abstract</h2>
          <p className="public-abstract">{record.abstract}</p>
        </section>
        <section className="public-detail-section" aria-labelledby="keywords-title">
          <h2 id="keywords-title">Keywords</h2>
          <ul className="public-keywords">
            {record.keywords.map(keyword => <li key={keyword}><Link to={`/explore?q=${encodeURIComponent(keyword)}`}>{keyword}</Link></li>)}
          </ul>
        </section>
        <section className="public-detail-section" aria-labelledby="pdf-title">
          <h2 id="pdf-title">Manuscript PDF</h2>
          <div className="public-pdf-access">
            <FileText size={20} aria-hidden="true" />
            <p><strong>Abstract only.</strong> Sign in to access eligible manuscripts in the institutional repository. <Link to="/login">Sign in</Link></p>
          </div>
        </section>
        <section className="public-detail-section" aria-labelledby="cite-title">
          <div className="public-section-heading">
            <h2 id="cite-title">Cite this research</h2>
            <button type="button" className="public-button public-button-small" onClick={copyCitation}>Copy citation</button>
          </div>
          <p className="public-citation">{citation}</p>
          {copy && <NotificationMessage kind={copy.kind} message={copy.message} onDismiss={() => setCopy(null)} />}
        </section>
        {related.length > 0 && <section className="public-detail-section" aria-labelledby="related-title">
          <h2 id="related-title">Related Research</h2>
          <ResearchResultList label="Related research" records={related} />
        </section>}
      </div>


    </div>
  </div>;
}
