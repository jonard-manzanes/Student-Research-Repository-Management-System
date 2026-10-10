import "../student/manuscript-detail.css";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { Breadcrumbs } from "../../components/Breadcrumbs";
import { HeadContentState, HeadPage } from "../../components/workspace/HeadUI";
import { HeadVersionPdf } from "../../components/workspace/HeadVersionPdf";
import { StudentSection, StudentEmptyState } from "../../components/student/StudentUI";
import { ManuscriptResearch } from "../../components/student/ManuscriptResearch";
import { RepositoryMetadata } from "../../components/student/RepositoryMetadata";
import { ManuscriptFeedback } from "../../components/student/ManuscriptFeedback";
import { Button } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadManuscript, applyHeadDecision } from "../../services/headWorkspaceService";
import type { HeadResource, HeadManuscriptDetail } from "../../types/headWorkspace";
import { headManuscriptAuthors } from "../../utils/headWorkspace";
import { getVersionReviewOutcome } from "../../utils/manuscriptDetail";
import { formatManuscriptDate, manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";

export default function HeadManuscriptDetail({ resource: supplied, repository = false }: { resource?: HeadResource<HeadManuscriptDetail>; repository?: boolean }) {
  const { id } = useParams();
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getHeadManuscript(token, id ?? "", repository, signal), [token, id, repository]);
  const resource = useHeadResource(load, supplied, true);
  const manuscript = !resource.isLoading && !resource.error ? resource.data : undefined;
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [message, setMessage] = useState<{ id: number; version: number; text: string } | null>(null);
  const [actionError, setActionError] = useState("");
  const parent = repository ? "/head/repository" : "/head/manuscripts";
  async function decide(revision: boolean) {
    if (!manuscript || pending.current) return;
    pending.current = true; setBusy(true); setActionError("");
    try {
      await applyHeadDecision(token, manuscript.id, manuscript.current_version, revision ? { remarks, dueDate } : undefined);
      setMessage({ id: manuscript.id, version: manuscript.current_version, text: revision ? "Revision request sent to the student." : "Manuscript approved." });
      setRevisionOpen(false); setRemarks(""); setDueDate("");
    } catch (failure) { setActionError(failure instanceof Error ? failure.message : "Could not save the review decision."); }
    finally { pending.current = false; setBusy(false); }
  }
  function submitRevision(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void decide(true); }
  const breadcrumbs = <Breadcrumbs items={[{ label: repository ? "Research repository" : "Department manuscripts", to: parent }, { label: repository ? "Research Details" : "Manuscript Details" }]} />;
  return <div className={repository ? "repository-details-page" : "manuscript-details-page"}>
    {repository && breadcrumbs}
    <HeadPage title={manuscript?.title ?? "Manuscript Details"}
    headerContent={manuscript ? repository ? <RepositoryMetadata
      authors={manuscript.members.map(member => [member.first_name, member.last_name].filter(Boolean).join(" "))}
      year={Number((manuscript.approved_at || manuscript.archived_at || manuscript.submitted_at)?.slice(0, 4)) || null}
      program={manuscript.program_name} adviser={manuscript.adviser_name} institutional accessNote="Department only" /> : <div className="head-detail-metadata">
      <span className={"status-badge status-" + manuscriptStatusTone(manuscript.status)}>{manuscriptStatusLabels[manuscript.status]}</span>
      <span>Latest version: v{manuscript.current_version}</span>{repository && <span>Department only</span>}
    </div> : undefined}>
    {!repository && breadcrumbs}
    {message?.id === manuscript?.id && message?.version === manuscript?.current_version && message && <p className="head-action-success" role="status">{message.text}</p>}
    {actionError && <p className="head-action-error" role="alert">{actionError}</p>}
    <HeadContentState resource={resource} unavailable="This manuscript is unavailable.">
      {manuscript && <div className="manuscript-detail">
        {!repository && <StudentSection title="Manuscript information">
          <dl className="head-detail-grid">
            <div className="head-detail-authors"><dt>Research members</dt><dd>{headManuscriptAuthors(manuscript) || "No member records available"}</dd></div>
            <div><dt>Adviser</dt><dd>{manuscript.adviser_name || "Not recorded"}</dd></div>
            <div><dt>Program</dt><dd>{manuscript.program_name || "Not recorded"}</dd></div>
            <div><dt>Department</dt><dd>{manuscript.department_name || "Not recorded"}</dd></div>
            <div><dt>Original submission</dt><dd>{formatManuscriptDate(manuscript.submitted_at)}</dd></div>
            {manuscript.academic_year && <div><dt>Academic year</dt><dd>{manuscript.academic_year}</dd></div>}
          </dl>
        </StudentSection>}
        <StudentSection title={repository ? "Abstract and keywords" : "Research information"}><ManuscriptResearch repository={repository} abstract={manuscript.abstract} keywords={manuscript.keywords} /></StudentSection>
        {!repository && <StudentSection title="Department review">
          {manuscript.permissions.canReview && !(message?.id === manuscript.id && message.version === manuscript.current_version) ? <>
            <div className="student-page-actions">
              <Button variant="primary" disabled={busy} onClick={() => void decide(false)}>Final approve</Button>
              <Button disabled={busy} aria-expanded={revisionOpen} aria-controls="head-revision-form" onClick={() => setRevisionOpen(value => !value)}>Return for revision</Button>
            </div>
            {revisionOpen && <form id="head-revision-form" className="head-review-form" onSubmit={submitRevision}>
              <div className="submit-field head-field"><label htmlFor="head-review-feedback">Revision feedback</label>
                <textarea id="head-review-feedback" required maxLength={10000} rows={4} value={remarks} disabled={busy} onChange={event => setRemarks(event.target.value)} /></div>
              <div className="submit-field head-field"><label htmlFor="head-review-deadline">Revision deadline</label>
                <input id="head-review-deadline" required type="date" min={new Date().toISOString().slice(0, 10)} value={dueDate} disabled={busy} onChange={event => setDueDate(event.target.value)} /></div>
              <div className="student-page-actions"><Button type="submit" variant="primary" disabled={busy || !remarks.trim()}>{busy ? "Saving…" : "Send revision request"}</Button></div>
            </form>}
          </> : <p className="head-note">This manuscript is read-only. Final review actions are available only to its assigned head while awaiting department review.</p>}
        </StudentSection>}
        <StudentSection title="Review history & revisions"><ManuscriptFeedback manuscript={manuscript} /></StudentSection>
        <StudentSection title={repository ? "Research Document" : "Version history"}>
          {!manuscript.versions.length ? <StudentEmptyState title="No manuscript versions">No PDF versions are recorded.</StudentEmptyState> :
            <ul className="head-compact-list">{manuscript.versions.map(version => <li className="head-version-row" key={version.id}>
              <div><h3>Version {version.version_number}{version.version_number === manuscript.current_version ? " · Latest" : ""}</h3>
                <p className="head-note">{version.file_name} · Uploaded {formatManuscriptDate(version.created_at)}{version.uploaded_by_name ? " · " + version.uploaded_by_name : ""}</p>
                <p className="head-note">{getVersionReviewOutcome(manuscript, version.version_number)}</p>
                {version.change_summary && <p className="head-note">{version.change_summary}</p>}
              </div>
              {version.file_name && <HeadVersionPdf manuscriptId={manuscript.id} version={version} token={token} repository={repository} />}
            </li>)}</ul>}
        </StudentSection>
        {!repository && <StudentSection title="Similarity reports">
          {!manuscript.similarityReports.length ? <p className="head-note">No similarity reports are recorded.</p> : <ul className="head-compact-list">
            {manuscript.similarityReports.map(report => <li className="head-attention-row" key={report.id}>
              <span>Version {manuscript.versions.find(version => version.id === report.manuscript_version_id)?.version_number ?? "not recorded"} · {report.status}</span>
              <span>{report.similarity_percentage !== null ? report.similarity_percentage + "%" : "Percentage not recorded"} · {formatManuscriptDate(report.generated_at || report.created_at)}</span>
            </li>)}
          </ul>}
        </StudentSection>}
      </div>}
    </HeadContentState>
    <Link className="student-text-link" to={parent}>Back to {repository ? "repository" : "manuscripts"}</Link>
  </HeadPage></div>;
}
