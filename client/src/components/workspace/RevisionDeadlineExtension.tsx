import { useRef, useState } from "react";
import { Button } from "../ui";
import { useAuth } from "../../hooks/useAuth";
import { extendRevisionDeadline } from "../../services/revisionDeadlineService";
import { manilaDate } from "../../utils/manuscriptRevision";
import type { ActiveRevisionDeadline } from "../../types/revisionDeadline";
import "./revision-deadline.css";

export function RevisionDeadlineExtension({ manuscriptId, currentVersion, role, revision, onExtended }: {
  manuscriptId: number; currentVersion: number; role: "adviser" | "department_head";
  revision: ActiveRevisionDeadline; onExtended?: (dueDate: string) => void;
}) {
  const { token } = useAuth();
  const [open, setOpen] = useState(false);
  const [dueDate, setDueDate] = useState("");
  const [savedDeadline, setSavedDeadline] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const currentDeadline = savedDeadline > (revision.due_date ?? "") ? savedDeadline : revision.due_date;
  const lowerBound = currentDeadline && currentDeadline > manilaDate() ? currentDeadline : manilaDate();
  const minimum = new Date(lowerBound + "T00:00:00Z");
  minimum.setUTCDate(minimum.getUTCDate() + 1);
  const inputId = `revision-extension-${revision.id}`;
  async function submit() {
    if (pending.current) return;
    setError("");
    if (!dueDate || dueDate <= manilaDate() || (currentDeadline && dueDate <= currentDeadline)) {
      setError("Choose a future date later than the current deadline."); return;
    }
    pending.current = true; setBusy(true);
    try {
      const updated = await extendRevisionDeadline(token, role, manuscriptId, revision.id, currentVersion, dueDate);
      setSavedDeadline(updated); setSuccess("Deadline extended. The student has been notified."); setOpen(false); setDueDate("");
      onExtended?.(updated);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to extend the deadline."); }
    finally { pending.current = false; setBusy(false); }
  }
  return <div className="revision-deadline-extension">
    <p>Revision deadline: {currentDeadline || "Not assigned"} <span>(Philippine time)</span></p>
    {success && <p role="status">{success}</p>}
    {!open ? <Button onClick={() => { setOpen(true); setError(""); setSuccess(""); }}>Extend Deadline</Button> :
      <form onSubmit={event => { event.preventDefault(); void submit(); }}>
        <label htmlFor={inputId}>New revision deadline</label>
        <input id={inputId} type="date" required min={minimum.toISOString().slice(0, 10)} value={dueDate} disabled={busy} onChange={event => setDueDate(event.target.value)} />
        {error && <p role="alert">{error}</p>}
        <div className="student-page-actions">
          <Button type="button" disabled={busy} onClick={() => { setOpen(false); setError(""); }}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy || !dueDate}>{busy ? "Saving…" : "Extend Deadline"}</Button>
        </div>
      </form>}
  </div>;
}
