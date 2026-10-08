import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { StudentEmptyState, StudentPage, StudentSection } from "../../components/student/StudentUI";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getStudentManuscript, getStudentManuscriptPdf } from "../../services/manuscriptService";
import { formatManuscriptDate, manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";

export default function Manuscript_Detail() {
  const { id } = useParams();
  const { hash } = useLocation();
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getStudentManuscript(token, id || "", signal), [token, id]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const [downloadError, setDownloadError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const revisionsRef = useRef<HTMLElement>(null);
  const versionsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (data && hash) (hash === "#revision-requests" ? revisionsRef : versionsRef).current?.scrollIntoView({ block: "start" });
  }, [data, hash]);
  async function downloadPdf() {
    if (!data) return;
    setDownloading(true);
    setDownloadError("");
    try {
      const blob = await getStudentManuscriptPdf(token, data.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = data.file_name || "manuscript.pdf";
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) { setDownloadError(failure instanceof Error ? failure.message : "Unable to download PDF."); }
    finally { setDownloading(false); }
  }
  return (
    <StudentPage title={data?.title || "Manuscript details"} description="View manuscript information, recorded feedback, and version history.">
      <Link className="student-text-link" to="/student/manuscripts">Back to manuscripts</Link>
      {isLoading ? <Card><LoadingState label="Loading manuscript details" /></Card> : error ? <Card><ErrorState description={error} /><Button onClick={refresh}>Try again</Button></Card> : data && (<>
        <StudentSection title="Manuscript information">
          <span className={"status-badge status-" + manuscriptStatusTone(data.status)}>{manuscriptStatusLabels[data.status]}</span>
          <dl className="student-profile-details mt-4">
            <div><dt>Version</dt><dd>v{data.current_version}</dd></div>
            <div><dt>Submitted</dt><dd>{formatManuscriptDate(data.submitted_at)}</dd></div>
            <div><dt>Adviser</dt><dd>{data.adviser_name || "Not assigned"}</dd></div>
            <div><dt>Department / program</dt><dd>{data.department_name || "Not set"} · {data.program_name || "Not set"}</dd></div>
            <div><dt>Authors</dt><dd>{data.members.length ? data.members.map(member => member.first_name + " " + member.last_name).join(", ") : "No member records"}</dd></div>
            <div><dt>Updated</dt><dd>{formatManuscriptDate(data.updated_at)}</dd></div>
          </dl>
          <div className="student-card-actions">
            {data.file_name && <Button variant="primary" disabled={downloading} onClick={() => void downloadPdf()}>{downloading ? "Downloading…" : "Download PDF"}</Button>}
            {data.permissions.canEditDraft && <Link className="button button-secondary" to={"/student/submit?draft=" + data.id}>Edit and submit draft</Link>}
          </div>
          {downloadError && <p className="submit-field-error" role="alert">{downloadError}</p>}
        </StudentSection>
        <StudentSection title="Research information">
          <h3>Abstract</h3><p className="whitespace-pre-wrap">{data.abstract || "No abstract provided."}</p>
          <h3 className="mt-4">Keywords</h3><p>{data.keywords || "No keywords provided."}</p>
        </StudentSection>
        <section ref={revisionsRef} id="revision-requests">
          <StudentSection title="Revision requests" description="Changes requested by your adviser or department head.">
            {data.revisions.length === 0 ? <StudentEmptyState title="No revision requests">There are no recorded revision requests for this manuscript.</StudentEmptyState> : <ul className="student-list">{data.revisions.map(revision => (
              <li key={revision.id}><div className="student-list-row"><h3>{revision.reviewer_role === "adviser" ? "Adviser" : "Department head"} · {revision.status}</h3>
                <p className="whitespace-pre-wrap">{revision.remarks}</p>{revision.due_date && <p>Due {formatManuscriptDate(revision.due_date)}</p>}</div></li>
            ))}</ul>}
          </StudentSection>
        </section>
        <StudentSection title="Review feedback">
          {data.reviews.length === 0 ? <StudentEmptyState title="No reviews yet">Recorded review decisions will appear here.</StudentEmptyState> : <ul className="student-list">{data.reviews.map(review => (
            <li key={review.id}><div className="student-list-row"><h3>{review.reviewer_name} · v{review.version_number}</h3><p>{review.decision.replaceAll("_", " ")} · {formatManuscriptDate(review.reviewed_at || review.created_at)}</p>{review.remarks && <p className="whitespace-pre-wrap">{review.remarks}</p>}</div></li>
          ))}</ul>}
        </StudentSection>
        <section ref={versionsRef} id="version-history">
          <StudentSection title="Version history">
            {data.versions.length === 0 ? <StudentEmptyState title="No uploaded versions">Attach a PDF when editing your draft.</StudentEmptyState> : <ul className="student-list">{data.versions.map(version => (
              <li key={version.id}><div className="student-list-row"><h3>Version {version.version_number} · {version.file_name}</h3><p>{version.status.replaceAll("_", " ")} · {formatManuscriptDate(version.created_at)}</p>{version.change_summary && <p>{version.change_summary}</p>}</div></li>
            ))}</ul>}
          </StudentSection>
        </section>
      </>)}
    </StudentPage>
  );
}
