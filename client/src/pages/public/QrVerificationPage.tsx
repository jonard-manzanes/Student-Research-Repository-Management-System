import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { CircleAlert, CircleCheck, CircleX } from "lucide-react";
import { PublicPageHeader, PublicSampleNotice } from "../../components/public/RepositoryUI";
import { findByRepositoryIdentifier } from "../../services/publicRepositoryService";

const formatDate = (value: string) => new Intl.DateTimeFormat("en-PH", { year: "numeric", month: "long", day: "numeric" }).format(new Date(value + "T00:00:00"));

export default function QrVerificationPage() {
  const [params, setParams] = useSearchParams();
  const submitted = params.get("code")?.trim().toUpperCase() ?? "";
  const [code, setCode] = useState(submitted);
  const record = submitted ? findByRepositoryIdentifier(submitted) : null;

  function verify(event: FormEvent) {
    event.preventDefault();
    setParams(code.trim() ? { code: code.trim().toUpperCase() } : {});
  }

  return <div className="public-container public-page public-narrow">
    <PublicPageHeader title="QR Verification" description="Confirm that a printed manuscript corresponds to a record in the EVSU Research Repository." />
    <form className="public-verify-form" onSubmit={verify}>
      <div className="public-field">
        <label htmlFor="verification-code">Repository identifier</label>
        <input id="verification-code" required value={code} placeholder="EVSU-OC-2026-0101" autoComplete="off" spellCheck={false}
          aria-describedby="verification-help" onChange={event => setCode(event.target.value)} />
      </div>
      <button type="submit" className="public-button public-button-primary">Verify Record</button>
      <p id="verification-help" className="public-field-help">Scan the QR code on the manuscript, or type the identifier printed beside it.</p>
    </form>

    {submitted && <section className="public-verify-result" aria-labelledby="verify-result-title" role="status">
      {!record ? <>
        <h2 id="verify-result-title" className="public-verify-status public-status-missing"><CircleAlert size={18} aria-hidden="true" />Verification Not Found</h2>
        <p>No repository record matches <span className="public-mono">{submitted}</span>. Check the identifier for typing errors. A missing record means this repository cannot confirm the document.</p>
      </> : <>
        {record.verificationStatus === "Verified"
          ? <h2 id="verify-result-title" className="public-verify-status public-status-verified"><CircleCheck size={18} aria-hidden="true" />Verified Repository Record</h2>
          : <h2 id="verify-result-title" className="public-verify-status public-status-invalid"><CircleX size={18} aria-hidden="true" />Verification Revoked or Invalid</h2>}
        <dl className="public-info-list">
          <div><dt>Research title</dt><dd><Link to={`/explore/${encodeURIComponent(record.id)}`}>{record.title}</Link></dd></div>
          <div><dt>Authors</dt><dd>{record.authors.join(", ")}</dd></div>
          <div><dt>Department</dt><dd>{record.department}</dd></div>
          <div><dt>Research year</dt><dd>{record.year}</dd></div>
          <div><dt>Repository identifier</dt><dd className="public-mono">{record.verificationCode}</dd></div>
          <div><dt>{record.verificationStatus === "Verified" ? "Verified on" : "Status recorded"}</dt><dd>{formatDate(record.verifiedAt)}</dd></div>
        </dl>
        {record.verificationStatus === "Revoked" && <p>This identifier is no longer valid. Do not rely on printed copies that carry it.</p>}
        {record.historical && <p className="public-record-note">This is a historical research record. Verification confirms that it is held in the repository; it does not represent a new academic approval.</p>}
      </>}
    </section>}

    <PublicSampleNotice />
    <p className="public-field-help">In this preview, a matching sample identifier does not confirm the authenticity of a real manuscript.</p>
  </div>;
}
