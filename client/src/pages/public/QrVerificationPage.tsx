import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { Button, Card, EmptyState } from "../../components/ui";
import { PageHeading } from "../../components/public/RepositoryUI";
import { publicResearch } from "./publicResearch";

export default function QrVerificationPage() {
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get("code") ?? "");
  const [submitted, setSubmitted] = useState<string | null>(null);
  const record = publicResearch.find(
    (item) => item.verificationCode === submitted,
  );
  function verify(event: FormEvent) {
    event.preventDefault();
    setSubmitted(code.trim().toUpperCase());
  }
  return (
    <div className="repository-container repository-page">
      <PageHeading label="QR verification" title="Look up a manuscript code">
        Match a printed verification code to a sample repository record.
      </PageHeading>
      <div className="repository-detail-grid">
        <Card>
          <div className="repository-section-heading">
            <span className="submit-section-step">01</span>
            <div>
              <h2>Enter the verification code</h2>
              <p>
                Use the text value printed alongside the manuscript QR code.
              </p>
            </div>
          </div>
          <form className="repository-stack" onSubmit={verify}>
            <div className="repository-field">
              <label htmlFor="verification-code">Verification code</label>
              <input
                required
                id="verification-code"
                value={code}
                placeholder="RR-2026-0001"
                aria-describedby="verification-help"
                onChange={(event) => {
                  setCode(event.target.value);
                  setSubmitted(null);
                }}
              />
            </div>
            <p id="verification-help">
              Try the sample code{" "}
              <button
                type="button"
                className="repository-text-button"
                onClick={() => {
                  setCode(publicResearch[0].verificationCode);
                  setSubmitted(null);
                }}
              >
                {publicResearch[0].verificationCode}
              </button>
              .
            </p>
            <Button type="submit" variant="primary">
              Look up code
            </Button>
          </form>
        </Card>
        <Card>
          <h2>Verification result</h2>
          {submitted === null ? (
            <EmptyState
              title="Ready to look up a code"
              description="Enter a code to view the matching sample record."
            />
          ) : record ? (
            <div
              className="repository-stack repository-verification-result"
              role="status"
            >
              <span className="repository-badge">Sample record found</span>
              <h3>{record.title}</h3>
              <p>{record.authors.join(" · ")}</p>
              <p>
                {record.department} · {record.year}
              </p>
              <p>Code: {record.verificationCode}</p>
              <Link
                className="button button-secondary"
                to={`/explore/${record.id}`}
              >
                View manuscript details →
              </Link>
            </div>
          ) : (
            <div role="status">
              <EmptyState
                title="No matching code"
                description="Check the code and try again. This preview searches sample records only."
              />
            </div>
          )}
        </Card>
      </div>
      <Card className="repository-access-note">
        <h2>About this preview</h2>
        <p>
          Verification uses local mock data. A matching sample code does not
          confirm the authenticity of a real manuscript.
        </p>
      </Card>
    </div>
  );
}
