import { Link } from "react-router";
import { Card } from "../../components/ui";
import { PageHeading } from "../../components/public/RepositoryUI";

export default function AboutPage() {
  return (
    <div className="repository-container repository-page">
      <PageHeading
        label="About the repository"
        title="Preserving knowledge. Connecting ideas."
      >
        A shared home for university research and academic discovery.
      </PageHeading>
      <Card>
        <div className="repository-section-heading">
          <span className="submit-section-step">01</span>
          <div>
            <h2>Our purpose</h2>
            <p>Make research easier to discover and understand.</p>
          </div>
        </div>
        <p>
          The University Research Repository brings together student manuscripts
          across disciplines. Explore research summaries, authors, and academic
          metadata to build on the work of our university community.
        </p>
      </Card>
      <div className="repository-grid">
        {[
          [
            "Discover",
            "Search by title, author, or keyword, then narrow your results by department, program, year, or research type.",
          ],
          [
            "Understand",
            "Read abstracts and manuscript metadata, explore related research, and copy a reference citation.",
          ],
          [
            "Verify",
            "Look up a manuscript verification code and review its matching sample archive record.",
          ],
        ].map(([title, description]) => (
          <Card key={title}>
            <h2>{title}</h2>
            <p className="repository-spaced">{description}</p>
          </Card>
        ))}
      </div>
      <Card>
        <h2>Access and responsible use</h2>
        <ul className="repository-policy-list">
          <li>
            Public records include research summaries and metadata approved for
            sharing.
          </li>
          <li>
            Records marked “Abstract only” provide a public summary with limited
            access to the full study.
          </li>
          <li>
            Credit the authors when referencing their work. Drafts and private
            review materials are outside the public repository.
          </li>
          <li>
            This frontend preview contains fictional sample data; manuscript
            files and real authenticity verification are unavailable.
          </li>
        </ul>
        <Link className="button button-primary" to="/explore">
          Explore the research →
        </Link>
      </Card>
    </div>
  );
}
