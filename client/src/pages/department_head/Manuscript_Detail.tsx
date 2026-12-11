import { ManuscriptDetailTabs } from '../../components/workspace/ManuscriptDetailTabs';
import { GrammarChecker } from '../../components/GrammarChecker';
import { SimilarityReport } from '../../components/SimilarityReport';
import { AiInsights } from "../../components/workspace/AiInsights";
import { ExpandableAbstract } from "../../components/ExpandableAbstract";
import { getManuscriptKeywords } from "../../utils/manuscriptDetail";
import "../../components/student/repository-details.css";
import { RevisionDeadlineExtension } from "../../components/workspace/RevisionDeadlineExtension";
import { manilaDate } from "../../utils/manuscriptRevision";
import { NotificationMessage } from "../../components/Notifications";
import "../student/manuscript-detail.css";
import "../../components/workspace/review-actions.css";
import "../../components/workspace/workspace-pages.css";
import "./head-manuscript-detail.css";
import { HeadReviewHistory } from "../../components/workspace/HeadReviewHistory";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { useParams } from "react-router";
import { Breadcrumbs } from "../../components/Breadcrumbs";
import { HeadContentState, HeadPage } from "../../components/workspace/HeadUI";
import { HeadManuscriptPdf } from "../../components/workspace/HeadManuscriptPdf";
import { HeadVersionPdf } from "../../components/workspace/HeadVersionPdf";
import { StudentSection, StudentEmptyState } from "../../components/student/StudentUI";
import { RepositoryRecordContent } from "../../components/student/RepositoryRecordContent";
import { RepositoryPdfPreview } from "../../components/student/RepositoryPdfPreview";
import { generateRepositoryCitation } from "../../utils/researchCitation";
import { RepositoryMetadata, RepositoryTitle } from "../../components/student/RepositoryMetadata";
import { ManuscriptFeedback } from "../../components/student/ManuscriptFeedback";
import { Button, Card, Modal } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadManuscript, getHeadRepositoryPdf, applyHeadDecision, summarizeHeadAbstract } from "../../services/headWorkspaceService";
import type { HeadResource, HeadManuscriptDetail } from "../../types/headWorkspace";
import { getVersionReviewOutcome, isFinalApproved } from "../../utils/manuscriptDetail";
import { formatManuscriptDate, manuscriptStatusTone } from "../../utils/studentManuscript";
import { repositoryStatusLabel } from "../../utils/adminRepository";

export default function HeadManuscriptDetail({ resource: supplied, repository = false }: { resource?: HeadResource<HeadManuscriptDetail>; repository?: boolean }) {
  const { id } = useParams();
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getHeadManuscript(token, id ?? "", repository, signal), [token, id, repository]);
  const resource = useHeadResource(load, supplied, true);
  const manuscript = !resource.isLoading && !resource.error ? resource.data : undefined;
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [approvalRemarks, setApprovalRemarks] = useState("");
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
      await applyHeadDecision(token, manuscript.id, manuscript.current_version,
        revision ? { revision: true, remarks, dueDate } : { revision: false, remarks: approvalRemarks.trim() || undefined });
      setCompletedDecision({ id: manuscript.id, version: manuscript.current_version });
      setMessage({ id: manuscript.id, version: manuscript.current_version, text: revision ? "Revision request sent to the student." : "Manuscript approved." });
      setRevisionOpen(false); setRemarks(""); setDueDate("");
      setApproveOpen(false); setApprovalRemarks("");
    } catch (failure) { setActionError(failure instanceof Error ? failure.message : "Could not save the review decision."); }
    finally { pending.current = false; setBusy(false); }
  }
  function submitRevision(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void decide(true); }
  const feedback = manuscript && <StudentSection title={repository ? "Review history & revisions" : "Review History"} className={repository ? "" : "review-section head-review-history-card"}>{repository ? <ManuscriptFeedback manuscript={manuscript} /> : <HeadReviewHistory manuscript={manuscript} />}</StudentSection>;
  const versions = repository && manuscript && <StudentSection title="Version history">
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
    {/* Approval errors show inside the confirmation modal while it is open. */}
    {actionError && !approveOpen && <NotificationMessage kind="error" message={actionError} onDismiss={() => setActionError("")} />}
  </>;

  if (!repository) {
    const titleWords = manuscript?.title.trim().split(/\s+/) ?? [];
    const lastTitleWord = titleWords.at(-1);
    const canReview = Boolean(manuscript?.permissions.canReview && !(completedDecision?.id === manuscript.id && completedDecision.version === manuscript.current_version));
    return <div className="head-page role-page adviser-review-page head-manuscript-review">
      <Breadcrumbs items={[{ label: "Department manuscripts", to: parent }, { label: "Manuscript Details" }]} />
      <header className="head-manuscript-header">
        <h1 title={manuscript?.title}>{manuscript ? <>{titleWords.slice(0, -1).join(' ')}{titleWords.length > 1 && ' '}<span className="head-title-ending">{lastTitleWord}{'\u00a0'}<span className={"head-title-status status-badge status-" + manuscriptStatusTone(manuscript.status)}>{repositoryStatusLabel(manuscript.status)}</span></span></> : "Manuscript Details"}</h1>
        {manuscript && <div className="head-manuscript-header-meta">
          <span className="head-header-version">Version {manuscript.current_version}</span>
        </div>}
      </header>
      {notifications}
      <HeadContentState resource={resource} unavailable="This manuscript is unavailable.">
        {manuscript && <ManuscriptDetailTabs key={`${manuscript.id}:${manuscript.current_version}`} overview={<div className="review-document-column">
            <Card className="review-section review-pdf-card">
              <HeadManuscriptPdf key={manuscript.id} manuscript={manuscript} token={token} />
            </Card>
        <StudentSection title="Analysis & Insights" className="review-section review-insights-card">
          <AiInsights token={token} manuscriptId={manuscript.id} version={manuscript.current_version} abstract={manuscript.abstract} keywords={manuscript.keywords} summarize={summarizeHeadAbstract} />

        </StudentSection>
          </div>}
          aside={<aside className="review-detail-aside">
            {manuscript.activeRevision && <StudentSection title="Revision deadline" className="review-section review-actions-card compact-review-actions">
              <RevisionDeadlineExtension key={manuscript.activeRevision.id} manuscriptId={manuscript.id} currentVersion={manuscript.current_version} role="department_head" revision={manuscript.activeRevision} onExtended={() => resource.onRetry?.()} />
            </StudentSection>}
        {canReview && <StudentSection title="Review Actions" className="review-section review-actions-card compact-review-actions head-review-actions-card review-decision-card">
            {!revisionOpen && <div className="review-actions">
              <Button variant="primary" disabled={busy} aria-haspopup="dialog" onClick={() => { setApproveOpen(true); setActionError(""); }}>Approve</Button>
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
            <Modal closeIcon className="admin-modal" open={approveOpen} title="Approve manuscript?" onClose={() => { if (!busy) setApproveOpen(false); }}
              footer={<>
                <Button type="button" disabled={busy} onClick={() => setApproveOpen(false)}>Cancel</Button>
                <Button type="button" variant="primary" disabled={busy} onClick={() => void decide(false)}>{busy ? "Approving…" : "Confirm approval"}</Button>
              </>}>
              <p>This is the final review. Version {manuscript.current_version} will be approved and archived in the department repository, and a verification QR code will be generated for it. This cannot be undone.</p>
              <div className="submit-field head-field"><label htmlFor="head-approval-remarks">Remarks (optional)</label>
                <textarea id="head-approval-remarks" maxLength={10000} rows={4} value={approvalRemarks} disabled={busy} placeholder="Add feedback to accompany your approval."
                  onChange={event => setApprovalRemarks(event.target.value)} />
                <p className="review-modal-hint">Remarks are saved with your review and visible to the student and adviser.</p></div>
              {actionError && <NotificationMessage kind="error" message={actionError} onDismiss={() => setActionError("")} />}
            </Modal>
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
              <div className="manuscript-research-info">
                <h3>Abstract</h3>
                <ExpandableAbstract text={manuscript.abstract?.trim() || "No abstract provided."} />
                <h3>Keywords</h3>
                {getManuscriptKeywords(manuscript.keywords).length
                  ? <ul className="manuscript-keywords" aria-label="Keywords">{getManuscriptKeywords(manuscript.keywords).map(tag => <li key={tag}>{tag}</li>)}</ul>
                  : <p>No keywords provided.</p>}
              </div>
            </Card>
            {feedback}
            <Card className="review-section review-versions-card">
              <h2>Version history</h2>
              {!manuscript.versions.length ? <p className="head-detail-empty">No manuscript versions recorded.</p> :
                <ol className="review-version-list">
                  {[...manuscript.versions].sort((left, right) => right.version_number - left.version_number).map(version => (
                    <li key={version.id} className={version.version_number === manuscript.current_version ? "current" : ""}>
                      <div>
                        <strong>Version {version.version_number}</strong>
                        {version.version_number === manuscript.current_version && <span className="current-version-mark">{manuscript.status === "under_department_head_review" ? "Being reviewed" : "Latest version"}</span>}
                      </div>
                      <span>{version.status.replaceAll("_", " ")}</span>
                      <time>{formatManuscriptDate(version.created_at)}</time>
                      {version.change_summary && <p>{version.change_summary}</p>}
                    </li>
                  ))}
                </ol>}
            </Card>
          </aside>}
          similarity={<StudentSection title="Internal Repository Similarity" className="review-section">
            {isFinalApproved(manuscript.status) ? <p className="head-note">Similarity checking is unavailable for finalized manuscripts.</p> : <SimilarityReport token={token} manuscriptId={manuscript.id} version={manuscript.current_version} />}
          </StudentSection>}
          grammar={<StudentSection title="Grammar Check" className="review-section">
            {isFinalApproved(manuscript.status) ? <p className="head-note">Grammar checking is unavailable for finalized manuscripts.</p> : <GrammarChecker key={`grammar:${manuscript.id}:${manuscript.current_version}`} token={token} manuscriptId={manuscript.id} version={manuscript.current_version} />}
          </StudentSection>} />}
      </HeadContentState>
    </div>;
  }

  const repositoryYear = Number((manuscript?.approved_at || manuscript?.archived_at || manuscript?.submitted_at)?.slice(0, 4)) || null;
  const repositoryVersion = manuscript?.versions.find(version => version.version_number === manuscript.current_version)
    ?? [...(manuscript?.versions ?? [])].sort((a,b) => b.version_number-a.version_number || b.id-a.id)[0];
  return <div className="student-repository-details repository-details-page">
    <Breadcrumbs items={[{ label: "Research Repository", to: parent }, { label: "Research Details" }]} />
    <HeadPage title={manuscript ? <RepositoryTitle title={manuscript.title} institutional /> : "Manuscript Details"} headerContent={manuscript ? <RepositoryMetadata
      authors={manuscript.members.map(member => [member.first_name, member.last_name].filter(Boolean).join(" "))}
      year={repositoryYear}
      program={manuscript.program_name} adviser={manuscript.adviser_name} /> : undefined}>
      {notifications}
      <HeadContentState resource={resource} unavailable="This manuscript is unavailable.">
        {manuscript && <RepositoryRecordContent key={manuscript.id} abstract={manuscript.abstract} keywords={manuscript.keywords}
          citation={generateRepositoryCitation({ id:String(manuscript.id), title:manuscript.title, year:repositoryYear, authors:manuscript.members })}
          document={<RepositoryPdfPreview token={token} manuscriptId={manuscript.id} fileName={repositoryVersion?.file_name ?? manuscript.file_name} version={repositoryVersion?.id} loadFile={getHeadRepositoryPdf} showFlipbook />}
          additional={<details className="repository-record-history"><summary>Review and version history</summary>{feedback}{versions}</details>} />}
      </HeadContentState>
    </HeadPage>
  </div>;
}
