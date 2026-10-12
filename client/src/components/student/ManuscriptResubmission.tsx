import { NotificationMessage } from "../../components/Notifications";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "../ui";
import type { StudentManuscriptDetail, StudentRevision } from "../../types/studentManuscript";
import { submitManuscriptRevision } from "../../services/manuscriptService";
import { isRevisionOverdue, REVISION_DEADLINE_PASSED, validateRevisionPdf } from "../../utils/manuscriptRevision";
import { formatManuscriptDate } from "../../utils/studentManuscript";
import { getRevisionDeadline } from "../../utils/manuscriptDetail";

export function ManuscriptResubmission({ manuscript, revision, token, today, onSubmitted }: {
  manuscript: StudentManuscriptDetail;
  revision: StudentRevision;
  token: string | null;
  today: Date;
  onSubmitted: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [response, setResponse] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const deadline = getRevisionDeadline(revision.due_date, today);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      if (isRevisionOverdue(revision.due_date)) throw new Error(REVISION_DEADLINE_PASSED);
      await validateRevisionPdf(file);
      if (!file) return;
      await submitManuscriptRevision(token, manuscript.id, {
        pdf: file, response, revisionId: revision.id, currentVersion: manuscript.current_version,
      });
      onSubmitted();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to submit the revision. Please try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return <section id="resubmit-manuscript" tabIndex={-1} className="manuscript-resubmission" aria-labelledby="resubmission-heading">
    <h2 id="resubmission-heading">Resubmit Manuscript</h2>
    <div className="manuscript-resubmission-feedback">
      <h3>Latest reviewer feedback</h3>
      <p className="manuscript-detail-note">{revision.reviewer_name?.trim() || "Reviewer name unavailable"} · {revision.reviewer_role === "adviser" ? "Adviser" : "Department head"} · Requested {formatManuscriptDate(revision.created_at)}</p>
      <p className="manuscript-feedback-remarks">{revision.remarks?.trim() || "No comments recorded."}</p>
      <p className={"manuscript-detail-note manuscript-deadline-" + (deadline?.tone ?? "normal")}>
        {deadline ? <><time dateTime={deadline.date}>{deadline.label}</time> · {deadline.remaining}</> : "No deadline recorded."}
      </p>
    </div>
    <form onSubmit={submit} className="manuscript-revision-form" aria-busy={busy}>
      <div className="form-field">
        <label htmlFor="revision-pdf">Revised manuscript PDF</label>
        <input id="revision-pdf" type="file" accept=".pdf,application/pdf" required disabled={busy}
          aria-describedby="revision-file-help" onChange={event => { setFile(event.target.files?.[0] ?? null); setError(""); }} />
        <p id="revision-file-help" className="manuscript-detail-note">{file ? "Selected: " + file.name : "Select one PDF, up to 20 MB."}</p>
      </div>
      <div className="form-field">
        <label htmlFor="revision-response">Response to reviewer <span className="manuscript-detail-note">(optional)</span></label>
        <textarea id="revision-response" rows={3} maxLength={10000} value={response} disabled={busy} onChange={event => setResponse(event.target.value)} />
      </div>
      {error && <NotificationMessage kind="error" message={error} onDismiss={() => setError("")} />}
      <div className="student-page-actions"><Button type="submit" variant="primary" disabled={busy || !file}>{busy ? "Submitting revision…" : "Submit Revision"}</Button></div>
    </form>
  </section>;
}
