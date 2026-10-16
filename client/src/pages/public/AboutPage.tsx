import { CampusBackdrop } from "../../components/public/EvsuAssets";
import { Link } from "react-router";
import { PublicPageHeader } from "../../components/public/RepositoryUI";

export default function AboutPage() {
  return <div className="public-container public-page">
    <section className="public-campus-banner">
      <CampusBackdrop />
      <PublicPageHeader title="About the Repository" description="Information about the EVSU Research Repository and how research records are published." />
    </section>

    <article className="public-prose">
      <section aria-labelledby="about-title">
        <h2 id="about-title">About the EVSU Research Repository</h2>
        <p>The EVSU Research Repository is the research catalog of Eastern Visayas State University – Ormoc Campus. It records research manuscripts produced by students and faculty and makes their titles, authors, abstracts, and keywords searchable in one place.</p>
      </section>

      <section aria-labelledby="purpose-title">
        <h2 id="purpose-title">Purpose of the Repository</h2>
        <ul>
          <li><strong>Research discovery.</strong> Readers can <Link to="/explore">browse research</Link> by department and year, or use <Link to="/search">Advanced Search</Link> to search titles, authors, keywords, and abstracts.</li>
          <li><strong>Institutional knowledge preservation.</strong> Approved manuscripts and historical research from the campus archive are kept together so earlier work remains findable.</li>
          <li><strong>Access to approved research.</strong> Public records include research with final approval and historical imports authorized for public metadata access.</li>
          <li><strong>Verification of repository records.</strong> Authorized historical records have a repository identifier that can be checked on the <Link to="/verify">Verify</Link> page.</li>
        </ul>
      </section>

      <section aria-labelledby="access-title">
        <h2 id="access-title">Research Access and Preservation</h2>
        <p>Public visitors can read research metadata and abstracts. Signed-in members of the university can read approved manuscripts in full. Public pages display metadata and abstracts only. Drafts, manuscripts under review, and review comments are never shown publicly.</p>
        <p>Historical research is added by repository administrators with its original authors, adviser, and research year. Its authors do not need repository accounts, and verification confirms that the record is held in the repository rather than representing a new academic approval.</p>
      </section>

      <section aria-labelledby="process-title">
        <h2 id="process-title">Research Submission and Publication Process</h2>
        <ol>
          <li>Students submit their manuscript and research details through their repository account.</li>
          <li>The research adviser reviews the manuscript and either requests revisions or approves it.</li>
          <li>The department head conducts the final review.</li>
          <li>After final approval, the manuscript metadata and abstract appear in the public catalog. Full manuscripts remain available through the signed-in institutional repository.</li>
        </ol>
        <p>Students, advisers, and department heads use the repository through their accounts. <Link to="/login">Sign in</Link></p>
      </section>
    </article>
  </div>;
}
