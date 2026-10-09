import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Breadcrumbs } from "../../components/Breadcrumbs";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { StudentEmptyState, StudentPage, StudentSection } from "../../components/student/StudentUI";
import { ManuscriptFeedback } from "../../components/student/ManuscriptFeedback";
import { ManuscriptPdf } from "../../components/student/ManuscriptPdf";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getStudentManuscript } from "../../services/manuscriptService";
import { formatManuscriptDate, manuscriptReviewStages, manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";
import { getCurrentRevision } from "../../utils/manuscriptRevision";
import { getManuscriptDetailTab, getManuscriptProgress, getManuscriptVersions, getRevisionDeadline, manuscriptDetailTabs } from "../../utils/manuscriptDetail";
import "./manuscript-detail.css";

export default function Manuscript_Detail() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getStudentManuscript(token, id || "", signal), [token, id]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  const activeTab = getManuscriptDetailTab(location.hash);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date();
      setToday(current => current.toDateString() === now.toDateString() ? current : now);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!data || isLoading || error || !location.hash) return;
    const index = manuscriptDetailTabs.findIndex(tab => tab.key === activeTab);
    const target = location.hash === "#manuscript-pdf-actions" ? document.getElementById("manuscript-pdf-actions") : tabRefs.current[index];
    target?.scrollIntoView({ block: "start" });
  }, [data, error, isLoading, location.hash, activeTab]);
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
  const revision = needsRevision ? getCurrentRevision(data?.revisions ?? [], reviewerRole) : undefined;
  const deadline = revision ? getRevisionDeadline(revision.due_date, today) : null;
  const progress = data ? getManuscriptProgress(data) : [];
  const versions = data ? getManuscriptVersions(data) : [];
  const authors = data?.members.map(member => (member.first_name + " " + member.last_name).trim()).filter(Boolean) ?? [];
  return (
    <div className="manuscript-details-page">
      <Breadcrumbs items={[{ label: "My Manuscripts", to: "/student/manuscripts" }, { label: "Manuscript Details" }]} />
      <StudentPage title={data && !isLoading && !error ? data.title : "Manuscript Details"}
        headerContent={data && !isLoading && !error ? <div className="manuscript-header-metadata">
          <span className={"status-badge status-" + manuscriptStatusTone(data.status)}>{manuscriptStatusLabels[data.status]}</span>
          <span>Latest version: v{data.current_version}</span>
          <span>Review stage: {manuscriptReviewStages[data.status]}</span>
          {deadline && <span className={"manuscript-deadline-" + deadline.tone}>
            <time dateTime={deadline.date}>{deadline.label}</time> · {deadline.remaining}
          </span>}
        </div> : undefined}>
        <div className="manuscript-detail">
          {isLoading ? <Card><LoadingState label="Loading manuscript details" /></Card> : error ? <Card><ErrorState title="Could not load manuscript details" description={error} /><Button onClick={refresh}>Try again</Button></Card> : data ? <>
            <div className="manuscript-tabs" role="tablist" aria-label="Manuscript details">
              {manuscriptDetailTabs.map((tab, index) => <button key={tab.key} type="button" role="tab"
                id={"manuscript-tab-" + tab.key} aria-controls={tab.panelId} aria-selected={activeTab === tab.key}
                tabIndex={activeTab === tab.key ? 0 : -1} ref={element => { tabRefs.current[index] = element; }}
                onClick={() => selectTab(index)} onKeyDown={event => onTabKeyDown(event, index)}>{tab.label}</button>)}
            </div>
            <section id="manuscript-overview" role="tabpanel" aria-labelledby="manuscript-tab-overview" tabIndex={0}
              hidden={activeTab !== "overview"} className="manuscript-tab-panel">
              <StudentSection title="Review progress" className="manuscript-progress-section">
                {data.status === "draft" && <p className="manuscript-detail-note">This draft has not been submitted for review.</p>}
                {data.status === "rejected" && <p className="manuscript-detail-note">Review closed: this manuscript was rejected. Completed stages reflect recorded workflow data.</p>}
                <ol className="manuscript-progress" aria-label="Manuscript approval progress">
                  {progress.map(step => <li key={step.label} className={"progress-" + step.state} aria-current={step.state === "current" ? "step" : undefined}>
                    <strong>{step.label}</strong><span>{step.state === "completed" ? "Completed" : step.state === "current" ? data.status === "rejected" ? "Review closed" : "Current stage" : "Upcoming"}</span>
                  </li>)}
                </ol>
                {revision && <div className="manuscript-active-revision">
                  <div><h3>Latest revision request</h3>
                    <p className="manuscript-detail-note">Requested by your {reviewerRole === "adviser" ? "adviser" : "department head"}{revision.created_at ? " · " + formatManuscriptDate(revision.created_at) : ""}. Review the requested changes before preparing your revision.</p>
                  </div>
                  <Link className="student-text-link" to="#revision-requests">View requested changes</Link>
                </div>}
              </StudentSection>
              <StudentSection title="Manuscript information">
                <dl className="manuscript-detail-grid">
                  <div className="manuscript-detail-authors"><dt>Authors</dt><dd>{authors.length ? authors.join(", ") : "No author records available"}</dd></div>
                  <div><dt>Adviser</dt><dd>{data.adviser_name?.trim() || "Not assigned"}</dd></div>
                  <div><dt>Program</dt><dd>{data.program_name?.trim() || "Not recorded"}</dd></div>
                  <div><dt>Department</dt><dd>{data.department_name?.trim() || "Not recorded"}</dd></div>
                  <div><dt>Original submission</dt><dd>{formatManuscriptDate(data.submitted_at)}</dd></div>
                </dl>
                {data.status === "draft" && data.permissions.canEditDraft && <div className="student-page-actions manuscript-draft-action">
                  <Link className="button button-primary" to={"/student/submit?draft=" + data.id}>Edit and submit draft</Link>
                </div>}
                {data.file_name?.trim() ? <ManuscriptPdf key={data.id + ":" + data.current_version + ":" + data.file_name} manuscriptId={data.id} fileName={data.file_name} /> : <p className="manuscript-detail-note">No PDF is attached to the latest version.</p>}
              </StudentSection>
              <StudentSection title="Research information">
                <div className="manuscript-research-info"><h3>Abstract</h3><p>{data.abstract?.trim() || "No abstract provided."}</p><h3>Keywords</h3><p>{data.keywords?.trim() || "No keywords provided."}</p></div>
              </StudentSection>
            </section>
            <section id="revision-requests" role="tabpanel" aria-labelledby="manuscript-tab-feedback" tabIndex={0}
              hidden={activeTab !== "feedback"} className="manuscript-tab-panel">
              <StudentSection title="Feedback & Revisions">
                {needsRevision && <p className="manuscript-detail-note manuscript-submission-note">Revised manuscript submission is not available yet.</p>}
                <ManuscriptFeedback key={data.id} manuscript={data} today={today} headerRevisionId={deadline ? revision?.id : undefined} />
              </StudentSection>
            </section>
            <section id="version-history" role="tabpanel" aria-labelledby="manuscript-tab-versions" tabIndex={0}
              hidden={activeTab !== "versions"} className="manuscript-tab-panel">
              <StudentSection title="Version History">
                {!versions.length ? <StudentEmptyState title="No uploaded versions">No PDF versions are recorded for this manuscript.</StudentEmptyState> : <ul className="manuscript-version-list">
                  {versions.map(version => <li key={version.id}>
                    <div className="manuscript-detail-row"><h3>Version {version.version_number}{version.version_number === data.current_version && <span className="manuscript-latest-version">Latest</span>}</h3><span className="manuscript-version-status">{version.status.replaceAll("_", " ")}</span></div>
                    <p className="manuscript-version-file">{version.file_name?.trim() || "No file recorded."}</p>
                    <p className="manuscript-detail-note">Uploaded {formatManuscriptDate(version.created_at)}</p>
                    {version.change_summary && <p className="manuscript-feedback-remarks">{version.change_summary}</p>}
                    {version.version_number === data.current_version && data.file_name?.trim()
                      ? <ManuscriptPdf key={data.id + ":" + data.current_version + ":" + data.file_name} manuscriptId={data.id} fileName={data.file_name} idPrefix={"manuscript-version-" + version.id + "-pdf"} />
                      : <p className="manuscript-detail-note">{version.version_number === data.current_version ? "No PDF is attached to this version." : "Preview and download are unavailable for previous versions."}</p>}
                  </li>)}
                </ul>}
              </StudentSection>
            </section>
          </> : <Card><StudentEmptyState title="Manuscript unavailable">No manuscript details were returned.</StudentEmptyState></Card>}
        </div>
      </StudentPage>
    </div>
  );
}
