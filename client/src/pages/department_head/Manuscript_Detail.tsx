import { RevisionDeadlineExtension } from "../../components/workspace/RevisionDeadlineExtension";
import { manilaDate } from "../../utils/manuscriptRevision";
import { NotificationMessage } from "../../components/Notifications";
import "../student/manuscript-detail.css";
import "../../components/workspace/review-actions.css";
import "../../components/workspace/workspace-pages.css";
import "./head-manuscript-detail.css";
import { HeadReviewHistory } from "../../components/workspace/HeadReviewHistory";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { Breadcrumbs } from "../../components/Breadcrumbs";
import { HeadContentState, HeadPage } from "../../components/workspace/HeadUI";
import { HeadManuscriptPdf } from "../../components/workspace/HeadManuscriptPdf";
import { HeadVersionPdf } from "../../components/workspace/HeadVersionPdf";
import { StudentSection, StudentEmptyState } from "../../components/student/StudentUI";
import { ManuscriptResearch } from "../../components/student/ManuscriptResearch";
import { RepositoryMetadata } from "../../components/student/RepositoryMetadata";
import { ManuscriptFeedback } from "../../components/student/ManuscriptFeedback";
import { Button, Card } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadManuscript, applyHeadDecision } from "../../services/headWorkspaceService";
import type { HeadResource, HeadManuscriptDetail } from "../../types/headWorkspace";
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
  const [completedDecision, setCompletedDecision] = useState<{ id: number; version: number } | null>(null);
  const [message, setMessage] = useState<{ id: number; version: number; text: string } | null>(null);
  const [actionError, setActionError] = useState("");
  const parent = repository ? "/head/repository" : "/head/manuscripts";
  async function decide(revision: boolean) {
    if (!manuscript || pending.current) return;
    pending.current = true; setBusy(true); setActionError("");
    try {
      await applyHeadDecision(token, manuscript.id, manuscript.current_version, revision ? { remarks, dueDate } : undefined);
      setCompletedDecision({ id: manuscript.id, version: manuscript.current_version });
      setMessage({ id: manuscript.id, version: manuscript.current_version, text: revision ? "Revision request sent to the student." : "Manuscript approved." });
      setRevisionOpen(false); setRemarks(""); setDueDate("");
    } catch (failure) { setActionError(failure instanceof Error ? failure.message : "Could not save the review decision."); }
    finally { pending.current = false; setBusy(false); }
  }
  function submitRevision(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void decide(true); }
  const feedback = manuscript && <StudentSection title={repository ? "Review history & revisions" : "Review History"} className={repository ? "" : "review-section head-review-history-card"}>{repository ? <ManuscriptFeedback manuscript={manuscript} /> : <HeadReviewHistory manuscript={manuscript} />}</StudentSection>;
  const versions = repository && manuscript && <StudentSection title="Research Document">
    {!manuscript.versions.length ? <StudentEmptyState title="No manuscript versions">No PDF versions are recorded.</StudentEmptyState> :
      <ul className="head-compact-list">{manuscript.versions.map(version => <li className="head-version-row" key={version.id}>
        <div><h3>Version {version.version_number}{version.version_number === manuscript.current_version ? " ? Latest" : ""}</h3>
          <p className="head-note">{version.file_name} ? Uploaded {formatManuscriptDate(version.created_at)}{version.uploaded_by_name ? " ? " + version.uploaded_by_name : ""}</p>
          <p className="head-note">{getVersionReviewOutcome(manuscript, version.version_number)}</p>
          {version.change_summary && <p className="head-note">{version.change_summary}</p>}
        </div>
        {version.file_name && <HeadVersionPdf manuscriptId={manuscript.id} version={version} token={token} repository />}
      </li>)}</ul>}
  </StudentSection>;
  const notifications = <>
    {message?.id === manuscript?.id && message?.version === manuscript?.current_version && message && <NotificationMessage kind="success" message={message.text} onDismiss={() => setMessage(null)} />}
    {actionError && <NotificationMessage kind="error" message={actionError} onDismiss={() => setActionError("")} />}
  </>;

  if (!repository) {
    const canReview = Boolean(manuscript?.permissions.canReview && !(completedDecision?.id === manuscript.id && completedDecision.version === manuscript.current_version));
    return <div className="head-page role-page adviser-review-page head-manuscript-review">
      <Breadcrumbs items={[{ label: "Department manuscripts", to: parent }, { label: "Manuscript Details" }]} />
      <header className="head-manuscript-header">
        <h1 title={manuscript?.title}>{manuscript?.title ?? "Manuscript Details"}</h1>
        {manuscript && <div className="head-manuscript-header-meta">
          <span className={"status-badge status-" + manuscriptStatusTone(manuscript.status)}>{manuscriptStatusLabels[manuscript.status]}</span>
          <span className="head-header-version">Version {manuscript.current_version}</span>
        </div>}
      </header>
      {notifications}
      <HeadContentState resource={resource} unavailable="This manuscript is unavailable.">
        {manuscript && <div className={"review-detail-grid" + (canReview ? " head-review-can-act" : "")}>
          <div className="review-document-column">
            <Card className="review-section review-pdf-card">
              <HeadManuscriptPdf key={manuscript.id} manuscript={manuscript} token={token} />
            </Card>
        <StudentSection title="Analysis & Insights" className="review-section review-insights-card">
          {!manuscript.similarityReports.length ? <p className="head-note">No analysis results recorded.</p> : <ul className="head-compact-list">
            {manuscript.similarityReports.map(report => <li className="head-attention-row" key={report.id}>
              <span>Version {manuscript.versions.find(version => version.id === report.manuscript_version_id)?.version_number ?? "not recorded"} · {report.status}</span>
              <span>{report.similarity_percentage !== null ? report.similarity_percentage + "%" : "Percentage not recorded"} · {formatManuscriptDate(report.generated_at || report.created_at)}</span>
            </li>)}
          </ul>}
        </StudentSection>
          </div>
          <aside className="review-detail-aside">
            {manuscript.activeRevision && <StudentSection title="Revision deadline" className="review-section review-actions-card compact-review-actions">
              <RevisionDeadlineExtension key={manuscript.activeRevision.id} manuscriptId={manuscript.id} currentVersion={manuscript.current_version} role="department_head" revision={manuscript.activeRevision} onExtended={() => resource.onRetry?.()} />
            </StudentSection>}
        {canReview && <StudentSection title="Review Actions" className="review-section review-actions-card compact-review-actions">
            {!revisionOpen && <div className="review-actions">
              <Button variant="primary" disabled={busy} onClick={() => void decide(false)}>Approve</Button>
              <Button disabled={busy} aria-expanded={revisionOpen} aria-controls="head-revision-form" onClick={() => setRevisionOpen(true)}>Request Revisions</Button>
            </div>}
            {revisionOpen && <form id="head-revision-form" className="head-review-form" onSubmit={submitRevision}>
              <div className="submit-field head-field"><label htmlFor="head-review-feedback">Revision feedback</label>
                <textarea id="head-review-feedback" required maxLength={10000} rows={4} value={remarks} disabled={busy} onChange={event => setRemarks(event.target.value)} /></div>
              <div className="submit-field head-field"><label htmlFor="head-review-deadline">Revision deadline</label>
                <input id="head-review-deadline" required type="date" min={manilaDate()} value={dueDate} disabled={busy} onChange={event => setDueDate(event.target.value)} /></div>
              <div className="student-page-actions review-inline-form-footer">
                <Button type="button" disabled={busy} onClick={() => { setRevisionOpen(false); setActionError(""); }}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={busy || !remarks.trim()}>{busy ? "Saving…" : "Send request"}</Button>
              </div>
            </form>}
        </StudentSection>}

            <Card className="review-section head-manuscript-information">
              <h2>Manuscript Information</h2>
              <dl className="head-manuscript-facts">
                <div className="head-manuscript-members"><dt>Members</dt><dd>{manuscript.members.length ? manuscript.members.map(member => member.first_name + " " + member.last_name).join(", ") : "No member records available"}</dd></div>
                <div><dt>Adviser</dt><dd>{manuscript.adviser_name || "Not recorded"}</dd></div>
                <div><dt>Program</dt><dd>{manuscript.program_name || "Not recorded"}</dd></div>
                <div><dt>Department</dt><dd>{manuscript.department_name || "Not recorded"}</dd></div>
                <div><dt>Submission date</dt><dd>{formatManuscriptDate(manuscript.submitted_at)}</dd></div>
                {manuscript.academic_year && <div><dt>Academic year</dt><dd>{manuscript.academic_year}</dd></div>}
              </dl>
              <ManuscriptResearch abstract={manuscript.abstract} keywords={manuscript.keywords} />
            </Card>
            {feedback}
          </aside>
        </div>}
      </HeadContentState>
    </div>;
  }

  return <div className="repository-details-page">
    <Breadcrumbs items={[{ label: "Research repository", to: parent }, { label: "Research Details" }]} />
    <HeadPage title={manuscript?.title ?? "Manuscript Details"} headerContent={manuscript ? <RepositoryMetadata
      authors={manuscript.members.map(member => [member.first_name, member.last_name].filter(Boolean).join(" "))}
      year={Number((manuscript.approved_at || manuscript.archived_at || manuscript.submitted_at)?.slice(0, 4)) || null}
      program={manuscript.program_name} adviser={manuscript.adviser_name} institutional accessNote="Department only" /> : undefined}>
      {notifications}
      <HeadContentState resource={resource} unavailable="This manuscript is unavailable.">
        {manuscript && <div className="manuscript-detail">
          <StudentSection title="Abstract and keywords"><ManuscriptResearch repository abstract={manuscript.abstract} keywords={manuscript.keywords} /></StudentSection>
          {feedback}
          {versions}
        </div>}
      </HeadContentState>
      <Link className="student-text-link" to={parent}>Back to repository</Link>
    </HeadPage>
  </div>;
}
