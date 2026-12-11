import { NotificationMessage } from "../../components/Notifications";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Breadcrumbs } from "../../components/Breadcrumbs";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { StudentEmptyState, StudentPage, StudentSection } from "../../components/student/StudentUI";
import { ManuscriptFeedback } from "../../components/student/ManuscriptFeedback";
import { ManuscriptResubmission } from "../../components/student/ManuscriptResubmission";
import { ManuscriptResearch } from "../../components/student/ManuscriptResearch";
import { GrammarChecker } from '../../components/GrammarChecker';
import { StudentManuscriptQr } from "../../components/student/StudentManuscriptQr";
import { RepositoryPdfPreview } from "../../components/student/RepositoryPdfPreview";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getStudentManuscript, getStudentManuscriptPdf } from "../../services/manuscriptService";
import { formatManuscriptDate, manuscriptCardStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";
import { isRevisionOverdue, REVISION_DEADLINE_PASSED, getCurrentRevision } from "../../utils/manuscriptRevision";
import { getManuscriptDetailTab, getManuscriptProgress, getManuscriptVersions, getRevisionDeadline, getVersionReviewOutcome, isFinalApproved, manuscriptDetailTabs } from "../../utils/manuscriptDetail";
import "./manuscript-detail.css";

export default function Manuscript_Detail() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getStudentManuscript(token, id || "", signal), [token, id]);
  const { data, error, isLoading, refresh } = useStudentResource(load, true);
  const showLoading = isLoading && !data;
  const activeTab = getManuscriptDetailTab(location.hash);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastFocusedNavigation = useRef("");
  const [completedRevision, setCompletedRevision] = useState<{ id: number; revisionId: number } | null>(null);
  const [submissionMessage, setSubmissionMessage] = useState<{ id: number; revisionId: number; text: string } | null>(null);
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
      const now = new Date();
      setToday(now);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  useEffect(() => {
    if (!data || isLoading || error || !location.hash) return;
    const navigationKey = data.id + ":" + location.key + ":" + location.hash;
    if (lastFocusedNavigation.current === navigationKey) return;
    lastFocusedNavigation.current = navigationKey;
    const index = manuscriptDetailTabs.findIndex(tab => tab.key === activeTab);
    const target = location.hash === "#resubmit-manuscript" ? document.getElementById("resubmit-manuscript") : tabRefs.current[index];
    target?.scrollIntoView({ block: "start" });
    if (location.hash === "#resubmit-manuscript") target?.focus({ preventScroll: true });
  }, [data, error, isLoading, location.hash, location.key, activeTab]);
  function selectTab(index: number) {
    navigate({ pathname: location.pathname, search: location.search, hash: manuscriptDetailTabs[index].hash });
  }
  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    if (event.key === "ArrowRight") next = (index + 1) % manuscriptDetailTabs.length;
    else if (event.key === "ArrowLeft") next = (index + manuscriptDetailTabs.length - 1) % manuscriptDetailTabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = manuscriptDetailTabs.length - 1;
    else return;
    event.preventDefault();
    selectTab(next);
    tabRefs.current[next]?.focus();
  }
  const needsRevision = data?.status === "revision_required" || data?.status === "department_head_revision_required";
  const reviewerRole = data?.status === "department_head_revision_required" ? "department_head" : "adviser";
  const revision = needsRevision ? data?.revisions.find(request => request.id === data.permissions.revisionRequestId) ?? getCurrentRevision(data?.revisions ?? [], reviewerRole) : undefined;
  const deadlineExpired = Boolean(needsRevision && revision && isRevisionOverdue(revision.due_date, today));
  const canResubmit = Boolean(!deadlineExpired && needsRevision && revision && data?.permissions.canResubmit && !(completedRevision?.id === data?.id && completedRevision?.revisionId === revision.id));
  const deadline = revision ? getRevisionDeadline(revision.due_date, today) : null;
  const progress = data ? getManuscriptProgress(data) : [];
  const versions = data ? getManuscriptVersions(data) : [];
  const authors = data?.members.map(member => (member.first_name + " " + member.last_name).trim()).filter(Boolean) ?? [];
  return (
    <div className="manuscript-details-page">
      <Breadcrumbs items={[{ label: "My Manuscripts", to: "/student/manuscripts" }, { label: "Manuscript Details" }]} />
      <StudentPage title={data && !showLoading && !error ? <>
        <span className="manuscript-detail-title-text">{data.title}</span>
        <span className={"status-badge status-in-title status-" + manuscriptStatusTone(data.status)}>{manuscriptCardStatusLabels[data.status]}</span>
      </> : "Manuscript Details"}>
        <div className="manuscript-detail">
          {deadlineExpired && <p className="manuscript-revision-error" role="status">{REVISION_DEADLINE_PASSED}</p>}
          {submissionMessage && submissionMessage.id === data?.id && <NotificationMessage kind="success" message={submissionMessage.text} onDismiss={() => setSubmissionMessage(null)} />}
          {showLoading ? <Card><LoadingState label="Loading manuscript details" /></Card> : error ? <Card><ErrorState title="Could not load manuscript details" description={error} /><Button onClick={refresh}>Try again</Button></Card> : data ? <>
            <div className="manuscript-tabs" role="tablist" aria-label="Manuscript details">
              {manuscriptDetailTabs.map((tab, index) => <button key={tab.key} type="button" role="tab"
                id={"manuscript-tab-" + tab.key} aria-controls={tab.panelId} aria-selected={activeTab === tab.key}
                tabIndex={activeTab === tab.key ? 0 : -1} ref={element => { tabRefs.current[index] = element; }}
                onClick={() => selectTab(index)} onKeyDown={event => onTabKeyDown(event, index)}>{tab.label}</button>)}
            </div>
            <div className="student-detail-workspace"><div className="student-detail-tabcontent">
            <section id="manuscript-overview" role="tabpanel" aria-labelledby="manuscript-tab-overview" tabIndex={0}
              hidden={activeTab !== "overview"} className="manuscript-tab-panel manuscript-overview-compact">

              <RepositoryPdfPreview key={data.id+':'+data.current_version} token={token} manuscriptId={data.id} fileName={data.file_name?.trim() || null} version={data.current_version} loadFile={getStudentManuscriptPdf} showFlipbook />
              <StudentSection title="Research information" className="manuscript-research-card">
                <ManuscriptResearch key={data.id + ":" + data.abstract} abstract={data.abstract} keywords={data.keywords} clampAbstract />
              </StudentSection>
            </section>
            <section id="manuscript-grammar" role="tabpanel" aria-labelledby="manuscript-tab-grammar" tabIndex={0}
              hidden={activeTab !== "grammar"} className="manuscript-tab-panel">
              <StudentSection title="Grammar Check">
                {data.file_name && !isFinalApproved(data.status)
                  ? <GrammarChecker key={`grammar:${data.id}:${data.current_version}`} token={token} manuscriptId={data.id} version={data.current_version} />
                  : <p className="manuscript-detail-note">Grammar checking is unavailable for this manuscript.</p>}
              </StudentSection>
            </section>
            <section id="revision-requests" role="tabpanel" aria-labelledby="manuscript-tab-feedback" tabIndex={0}
              hidden={activeTab !== "feedback"} className="manuscript-tab-panel">
              <StudentSection title="Revisions">
                {canResubmit && revision && <ManuscriptResubmission key={data.id + ":" + revision.id} manuscript={data} revision={revision} token={token} today={today}
                  onSubmitted={() => { setCompletedRevision({ id: data.id, revisionId: revision.id }); setSubmissionMessage({ id: data.id, revisionId: revision.id, text: "Revision submitted successfully. Your manuscript has returned to review." }); selectTab(0); tabRefs.current[0]?.focus(); }} />}
                {needsRevision && !canResubmit && !deadlineExpired && <p className="manuscript-detail-note">Resubmission is available to research members only while an eligible revision request is active.</p>}
                {!needsRevision && <p className="manuscript-detail-note">There is no active revision request. Review history remains available beside these tabs.</p>}
              </StudentSection>
            </section>
            </div><aside className="student-detail-aside">
              <StudentSection title="Review progress" className="manuscript-progress-section">
                {data.status === "draft" && <p className="manuscript-detail-note">This draft has not been submitted for review.</p>}
                {data.status === "rejected" && <p className="manuscript-detail-note">Review closed: this manuscript was rejected.</p>}
                <ol className="manuscript-progress" aria-label="Manuscript approval progress">
                  {progress.map(step => <li key={step.label} className={"progress-" + step.state + (step.isActive ? " progress-active" : "")} aria-current={step.isActive ? "step" : undefined}>
                    <strong>{step.label}</strong><span>{step.status}</span>
                  </li>)}
                </ol>
              </StudentSection>
              {needsRevision && <div className="manuscript-revision-notice">
                <div><p>Review the requested changes before uploading your revised manuscript.</p>
                  {deadline ? <p className={"manuscript-detail-note manuscript-deadline-" + deadline.tone}><time dateTime={deadline.date}>{deadline.label}</time> · {deadline.remaining}</p> : <p className="manuscript-detail-note">No deadline recorded.</p>}
                </div>
                {canResubmit && <Button onClick={() => navigate({ pathname: location.pathname, search: location.search, hash: "#resubmit-manuscript" })}>Resubmit Manuscript</Button>}
              </div>}
              <StudentSection title="Manuscript information">
                <dl className="manuscript-detail-grid">
                  <div className="manuscript-detail-authors"><dt>Authors</dt><dd>{authors.length ? authors.join(", ") : "No author records available"}</dd></div>
                  <div><dt>Adviser</dt><dd>{data.adviser_name?.trim() || "Not assigned"}</dd></div>
                  <div><dt>Program</dt><dd>{data.program_name?.trim() || '\u2014'}</dd></div>
                  <div><dt>Department</dt><dd>{data.department_name?.trim() || '\u2014'}</dd></div>
                  <div><dt>Original submission</dt><dd>{formatManuscriptDate(data.submitted_at)}</dd></div>
                </dl>
                {(data.status === "approved" || data.status === "archived") && <StudentManuscriptQr key={data.id + ":" + data.current_version} token={token} manuscriptId={data.id} currentVersion={data.current_version} />}
                {data.status === "draft" && data.permissions.canEditDraft && <div className="student-page-actions manuscript-draft-action">
                  <Link className="button button-primary" to={"/student/submit?draft=" + data.id}>Edit and submit draft</Link>
                </div>}
              </StudentSection>
              <StudentSection title="Version history">
                {versions.length > 0 && <p className="manuscript-detail-note manuscript-version-availability">Submitter names and later submission dates are not recorded. Later dates reflect file uploads.</p>}
                {!versions.length ? <StudentEmptyState title="No uploaded versions">No PDF versions are recorded for this manuscript.</StudentEmptyState> : <ul className="manuscript-version-list">
                  {versions.map(version => <li key={version.id} className="manuscript-version-row">
                    <div className="manuscript-version-information">
                    <div className="manuscript-detail-row"><h3>Version {version.version_number}{version.version_number === data.current_version && <span className="manuscript-latest-version">Latest</span>}</h3></div>
                    <p className="manuscript-version-file">{version.file_name?.trim() || "No file recorded."}</p>
                    <p className="manuscript-detail-note">{version.version_number === 1 && data.submitted_at ? "Submitted " + formatManuscriptDate(data.submitted_at) : "Uploaded " + formatManuscriptDate(version.created_at)}</p>
                    <p className="manuscript-detail-note">{getVersionReviewOutcome(data, version.version_number) === "No review decision recorded" ? "Version status · " + version.status.replaceAll("_", " ") : "Review outcome · " + getVersionReviewOutcome(data, version.version_number)}</p>
                    {version.change_summary && <p className="manuscript-feedback-remarks">{version.change_summary}</p>}
                    </div>
                    {version.version_number === data.current_version && data.file_name?.trim()
                      ? <Link className="student-text-link" to={{ pathname: location.pathname, search: location.search, hash: '#overview' }}>View current document</Link>
                      : <p className="manuscript-detail-note">{version.version_number === data.current_version ? "No PDF is attached to this version." : "Preview and download are unavailable for previous versions."}</p>}
                  </li>)}
                </ul>}
              </StudentSection>

              <StudentSection title="Review History"><ManuscriptFeedback key={data.id} manuscript={data} today={today} excludeRevisionId={canResubmit ? revision?.id : undefined} /></StudentSection>
            </aside></div>
          </> : <Card><StudentEmptyState title="Manuscript unavailable">No manuscript details were returned.</StudentEmptyState></Card>}
        </div>
      </StudentPage>
    </div>
  );
}
