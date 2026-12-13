import { getManuscriptKeywords } from '../../utils/manuscriptDetail';
import '../../components/student/repository-details.css';
import type { ManuscriptStatus } from '../../types/studentManuscript';
import { ManuscriptDetailTabs } from '../../components/workspace/ManuscriptDetailTabs';
import { repositoryStatusLabel } from '../../utils/adminRepository';
import { manuscriptStatusTone } from '../../utils/studentManuscript';
import '../department_head/head-manuscript-detail.css';
import { GrammarChecker } from '../../components/GrammarChecker';
import { SimilarityReport } from '../../components/SimilarityReport';
import { isFinalApproved } from '../../utils/manuscriptDetail';
import { retainPdfUrl } from '../../services/privatePdfCache';
import { RevisionDeadlineExtension } from "../../components/workspace/RevisionDeadlineExtension";
import { AiManuscriptAnalysis } from "../../components/workspace/AiManuscriptAnalysis";
import { ExpandableAbstract } from "../../components/ExpandableAbstract";
import { manilaDate } from "../../utils/manuscriptRevision";
import { NotificationMessage } from "../../components/Notifications";
import "../../components/workspace/review-actions.css";
import "../../components/workspace/workspace-pages.css";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../../hooks/useAuth";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import {
  approveManuscript,
  getManuscriptPdf,
  getReviewableManuscript,
  getAdviserManuscriptAnalysis,
  startAdviserManuscriptAnalysis,
  requestManuscriptRevision,
} from "../../services/adviserReviewService";
import type { AdviserReviewDetail } from "../../types/adviserReview";
import { FlipbookViewer } from "../../components/workspace/FlipbookViewer";

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
}

function getLocalDateInputValue() {
  return manilaDate();
}

export default function Review_Manuscript() {
  const { id } = useParams();
  const { token } = useAuth();
  const [detail, setDetail] = useState<AdviserReviewDetail | null>(null);
  const [pdfUrl, setPdfUrl] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [pdfError, setPdfError] = useState("");
  const [remarks, setRemarks] = useState("");
  const [approvalRemarks, setApprovalRemarks] = useState("");
  const [revisionDueDate, setRevisionDueDate] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [isActing, setIsActing] = useState(false);
  const [activeAction, setActiveAction] = useState<"approve" | "revision" | null>(null);
  const requestError = !token
    ? "Your session is no longer active. Please sign in again."
    : !id
      ? "Invalid manuscript identifier."
      : "";

  useEffect(() => {
    let isCurrent = true;
    let releasePdf: (() => void) | undefined;
    const controller = new AbortController();

    if (!token || !id) return;
    const currentToken = token;
    const currentId = id;

    async function loadManuscript() {
      setIsLoading(true);
      setError("");
      setPdfError("");
      setPdfUrl("");
      setDetail(null);
      // Fresh details identify the current version before revalidating its private bytes.
      let manuscript: AdviserReviewDetail;
      try {
        manuscript = await getReviewableManuscript(currentToken, currentId);
        if (!isCurrent) return;
        setDetail(manuscript);
      } catch (loadError) {
        if (isCurrent) setError(loadError instanceof Error ? loadError.message : "Unable to load manuscript.");
        return;
      } finally {
        if (isCurrent) setIsLoading(false);
      }
      try {
        const pdf = await getManuscriptPdf(currentToken, Number(currentId), controller.signal, manuscript.current_version);
        if (!isCurrent) return;
        const lease = retainPdfUrl(pdf);
        releasePdf = lease.release;
        setPdfUrl(lease.url);
      } catch (pdfLoadError) {
        if (isCurrent) setPdfError(pdfLoadError instanceof Error ? pdfLoadError.message : "The PDF could not be loaded.");
      }
    }
    void Promise.resolve().then(loadManuscript);

    return () => {
      isCurrent = false;
      controller.abort(); releasePdf?.();
    };
  }, [id, token]);

  async function handleApprove() {
    if (!detail || !token) return;
    setIsActing(true);
    setActionError("");
    try {
      await approveManuscript(token, detail.id, approvalRemarks.trim());
      setActionMessage("Manuscript approved and forwarded to the department head.");
      setDetail(current => current ? { ...current, status: "under_department_head_review", version_status: "under_review", versions: current.versions.map(version => version.version_number === current.current_version ? { ...version, status: "under_review" } : version) } : current);
      setActiveAction(null);
    } catch (actionFailure) {
      setActionError(actionFailure instanceof Error ? actionFailure.message : "Unable to approve manuscript.");
    } finally {
      setIsActing(false);
    }
  }

  async function handleRequestRevision() {
    if (!detail || !token) return;
    if (!remarks.trim()) {
      setActionError("Enter remarks explaining the requested revisions.");
      return;
    }
    if (!revisionDueDate) {
      setActionError("Select a due date for the requested revisions.");
      return;
    }
    setIsActing(true);
    setActionError("");
    try {
      const message = await requestManuscriptRevision(
        token,
        detail.id,
        remarks.trim(),
        revisionDueDate,
      );
      setActionMessage(message);
      setDetail(current => current ? { ...current, status: "revision_required" } : current);
      setActiveAction(null);
      setDetail(await getReviewableManuscript(token, String(detail.id)));
      setRemarks("");
      setRevisionDueDate("");
    } catch (actionFailure) {
      setActionError(actionFailure instanceof Error ? actionFailure.message : "Unable to request revisions.");
    } finally {
      setIsActing(false);
    }
  }

  if (requestError || error || !detail) {
    if (!requestError && !error && isLoading) {
      return <LoadingState label="Loading assigned manuscript and current PDF" />;
    }
    return (
      <div className="role-page adviser-review-page head-manuscript-review">
        <Link className="review-back-link" to="/adviser/reviews">← Back to manuscript reviews</Link>
        <ErrorState title="Manuscript unavailable" description={requestError || error || "This manuscript is not available for adviser review."} />
      </div>
    );
  }
  if (isLoading) return <LoadingState label="Loading assigned manuscript and current PDF" />;

  const members = detail.members.length
    ? detail.members
    : [{
      id: detail.student_id,
      first_name: detail.student_first_name,
      last_name: detail.student_last_name,
      email: detail.student_email,
      is_lead: 1,
    }];

  return (
    <div className="role-page adviser-review-page head-manuscript-review">
      <Link className="review-back-link" to="/adviser/reviews">← Back to manuscript reviews</Link>
      <header className="head-manuscript-header">
        <h1 title={detail.title}>{detail.title.trim().split(/\s+/).slice(0,-1).join(' ')}{detail.title.trim().split(/\s+/).length > 1 && ' '}<span className="head-title-ending">{detail.title.trim().split(/\s+/).at(-1)}{'\u00a0'}<span className={'head-title-status status-badge status-'+manuscriptStatusTone(detail.status as ManuscriptStatus)}>{repositoryStatusLabel(detail.status)}</span></span></h1>
        <span className="head-header-version">Version {detail.current_version}</span>
      </header>

      {actionMessage && <NotificationMessage kind="success" message={actionMessage} onDismiss={() => setActionMessage("")} />}
      {actionError && <NotificationMessage kind="error" message={actionError} onDismiss={() => setActionError("")} />}

      <ManuscriptDetailTabs key={`${detail.id}:${detail.current_version}`} overview={<div className="review-document-column">
          <Card className="review-section review-pdf-card">
            <div className="review-section-heading" style={{ flexDirection: "row", alignItems: "flex-start" }}>
              <div className="min-w-0 flex-1">
                <h2>PDF manuscript</h2>
              </div>
              {pdfUrl && (
                <a className="button button-secondary button-sm shrink-0" href={pdfUrl} download={detail.file_name || "manuscript.pdf"}>
                  Download PDF
                </a>
              )}
            </div>
            {pdfError ? (
              <><NotificationMessage kind="error" message={pdfError} /><p className="review-muted">PDF preview unavailable. Reload this page to retry.</p></>
            ) : pdfUrl ? (
              <FlipbookViewer file={pdfUrl} title={detail.title} filename={detail.file_name || "manuscript.pdf"} />
            ) : (
              <LoadingState label="Loading PDF preview" />
            )}
          </Card>

          <Card className="review-section review-insights-card">
            <AiManuscriptAnalysis token={token} manuscriptId={detail.id} version={detail.current_version} getStatus={getAdviserManuscriptAnalysis} start={startAdviserManuscriptAnalysis} />


          </Card>
        </div>}
        aside={<aside className="review-detail-aside">
          {detail.activeRevision && <Card className="review-section review-actions-card compact-review-actions">
            <h2>Revision deadline</h2>
            <RevisionDeadlineExtension key={detail.activeRevision.id} manuscriptId={detail.id} currentVersion={detail.current_version} role="adviser" revision={detail.activeRevision} onExtended={dueDate => setDetail(current => current?.activeRevision ? { ...current, activeRevision: { ...current.activeRevision, due_date: dueDate } } : current)} />
          </Card>}
          {detail.status === "under_adviser_review" && (
            <Card className="review-section review-actions-card compact-review-actions review-decision-card">
              <h2>Review actions</h2>
              {!activeAction && <div className="review-actions">
                <Button variant="primary" disabled={isActing} aria-expanded={activeAction === "approve"} aria-controls="inline-review-form" onClick={() => { setActiveAction("approve"); setActionError(""); }}>Approve</Button>
                <Button variant="secondary" disabled={isActing} aria-expanded={activeAction === "revision"} aria-controls="inline-review-form" onClick={() => { setActiveAction("revision"); setActionError(""); }}>Request revisions</Button>
              </div>}
              {activeAction && (
                <form id="inline-review-form" className="review-inline-form" onSubmit={(event) => {
                  event.preventDefault();
                  if (!isActing) void (activeAction === "approve" ? handleApprove() : handleRequestRevision());
                }}>
                  <h3>{activeAction === "approve" ? "Approve manuscript" : "Request revision"}</h3>
                  {activeAction === "revision" ? (
                    <>
                      <div className="review-action-field">
                        <label className="review-modal-label" htmlFor="revision-due-date">Revision due date</label>
                        <input
                          id="revision-due-date"
                          className="review-revision-date"
                          type="date"
                          value={revisionDueDate}
                          min={getLocalDateInputValue()}
                          required
                          disabled={isActing}
                          onChange={(event) => {
                            setRevisionDueDate(event.target.value);
                            setActionError("");
                          }}
                        />
                      </div>
                      <div className="review-action-field">
                        <label className="review-modal-label" htmlFor="revision-remarks">Explain the changes required</label>
                        <textarea
                          id="revision-remarks"
                          className="review-revision-textarea"
                          value={remarks}
                          onChange={(event) => {
                            setRemarks(event.target.value);
                            setActionError("");
                          }}
                          disabled={isActing}
                          rows={4}
                          maxLength={10000}
                          placeholder="Provide clear, actionable revision guidance."
                        />
                        <p className="review-modal-hint">Remarks are visible to the student.</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <p>Approving this manuscript forwards it to the department head for review.</p>
                      <div className="review-action-field">
                        <label className="review-modal-label" htmlFor="approval-remarks">Remarks (optional)</label>
                        <textarea
                          id="approval-remarks"
                          className="review-revision-textarea"
                          value={approvalRemarks}
                          onChange={(event) => {
                            setApprovalRemarks(event.target.value);
                            setActionError("");
                          }}
                          rows={4}
                          maxLength={10000}
                          disabled={isActing}
                          placeholder="Add feedback to accompany your approval."
                        />
                        <p className="review-modal-hint">Remarks are saved with your review and visible to the student and department head.</p>
                      </div>
                    </>
                  )}
                  <div className="review-inline-form-footer">
                    <Button type="button" disabled={isActing} onClick={() => { setActiveAction(null); setActionError(""); }}>Cancel</Button>
                    <Button type="submit" variant="primary" disabled={isActing || (activeAction === "revision" && (!remarks.trim() || !revisionDueDate))}>
                      {activeAction === "approve" ? (isActing ? "Approving..." : "Approve and forward") : (isActing ? "Sending..." : "Send request")}
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          )}

          <Card className="review-section head-manuscript-information">
            <h2>Manuscript Information</h2>
            <dl className="head-manuscript-facts">
              <div className="head-manuscript-members"><dt>Members</dt><dd>{members.map(member=>[member.first_name,member.last_name].filter(Boolean).join(' ')).join(', ') || '\u2014'}</dd></div>
              <div><dt>Adviser</dt><dd>{[detail.adviser_first_name,detail.adviser_last_name].filter(Boolean).join(' ') || '\u2014'}</dd></div>
              <div><dt>Program</dt><dd>{detail.program_name || '\u2014'}</dd></div>
              <div><dt>Department</dt><dd>{detail.department_name || '\u2014'}</dd></div>
              <div><dt>Submitted date</dt><dd>{formatDate(detail.submitted_at)}</dd></div>
            </dl>
            <div className="manuscript-research-info">
              <h3>Abstract</h3><ExpandableAbstract text={detail.abstract || 'No abstract provided.'} />
              <h3>Keywords</h3>{getManuscriptKeywords(detail.keywords).length ? <ul className="manuscript-keywords" aria-label="Keywords">{getManuscriptKeywords(detail.keywords).map(tag=><li key={tag}>{tag}</li>)}</ul> : <p>No keywords provided.</p>}
            </div>
          </Card>
          <Card className="review-section head-review-history-card">
              <h2>Review History</h2>
              {detail.reviews.length ? (
                <div className="review-history-list">
                  {detail.reviews.map((review) => (
                    <article key={review.id}>
                      <div className="review-history-heading">
                        <strong>{review.reviewer_name}</strong>
                        <span>{review.reviewer_role.replaceAll("_", " ")}</span>
                      </div>
                      <p className="review-decision">{review.decision.replaceAll("_", " ")}</p>
                      {review.remarks && <p>{review.remarks}</p>}
                      <time>{formatDate(review.reviewed_at || review.created_at)}</time>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="review-muted">No previous reviews.</p>
              )}

          </Card>

          <Card className="review-section review-versions-card">
            <h2>Version history</h2>
            <ol className="review-version-list">
              {detail.versions.map((version) => (
                <li key={version.id} className={version.version_number === detail.current_version ? "current" : ""}>
                  <div>
                    <strong>Version {version.version_number}</strong>
                    {version.version_number === detail.current_version && <span className="current-version-mark">{detail.status === "under_adviser_review" ? "Being reviewed" : "Latest version"}</span>}
                  </div>
                  <span>{version.status.replaceAll("_", " ")}</span>
                  <time>{formatDate(version.created_at)}</time>
                  {version.change_summary && <p>{version.change_summary}</p>}
                </li>
              ))}
            </ol>
          </Card>
        </aside>}
        similarity={<Card className="review-section"><h2>Internal Repository Similarity</h2>{isFinalApproved(detail.status) ? <p className="head-note">Similarity checking is unavailable for finalized manuscripts.</p> : <SimilarityReport token={token} manuscriptId={detail.id} version={detail.current_version} />}</Card>}
        grammar={<Card className="review-section"><h2>Grammar Check</h2>{isFinalApproved(detail.status) ? <p className="head-note">Grammar checking is unavailable for finalized manuscripts.</p> : <GrammarChecker token={token} manuscriptId={detail.id} version={detail.current_version} />}</Card>} />


    </div>
  );
}
