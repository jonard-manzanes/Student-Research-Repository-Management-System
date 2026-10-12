import { NotificationMessage } from "../../components/Notifications";
import { useEffect, useRef } from "react";
import { Button } from "../ui";
import type { useManuscriptPdf } from "../../hooks/useManuscriptPdf";

export function ManuscriptPdf({ fileName, pdf, isActive = true, idPrefix = "manuscript-pdf", previewLabel = "Latest PDF preview", compact = false, showPreview = true }: { fileName: string; pdf: ReturnType<typeof useManuscriptPdf>; isActive?: boolean; idPrefix?: string; previewLabel?: string; compact?: boolean; showPreview?: boolean }) {
  const { previewUrl, loading, error, loadPdf, closePreview } = pdf;
  const previewRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const previousPreview = useRef("");
  useEffect(() => {
    if (previewUrl && previewUrl !== previousPreview.current && isActive) previewRef.current?.focus();
    previousPreview.current = previewUrl;
  }, [previewUrl, isActive]);
  function close() {
    closePreview();
    triggerRef.current?.focus();
  }
  return <div id={idPrefix + "-actions"}>
    <div className="student-page-actions">
      <Button variant="primary" size={compact ? "sm" : "md"} aria-label={compact ? "Download PDF: " + fileName : undefined} disabled={loading !== null} onClick={() => void loadPdf("download")}>{loading === "download" ? "Downloading…" : compact ? "Download" : "Download PDF"}</Button>
      {showPreview && <button className={"button button-secondary button-" + (compact ? "sm" : "md")} aria-label={compact ? (previewUrl ? "Close PDF preview: " : "Preview PDF: ") + fileName : undefined} type="button" ref={triggerRef} disabled={loading !== null && !previewUrl} onClick={() => previewUrl ? close() : void loadPdf("preview")} aria-controls={idPrefix + "-preview"} aria-expanded={Boolean(previewUrl)}>{previewUrl ? "Close PDF preview" : loading === "preview" ? "Loading preview…" : compact ? "Preview" : "Preview PDF"}</button>}
    </div>
    {loading && <p role="status" className="manuscript-detail-note">{loading === "preview" ? "Loading secure PDF preview…" : "Downloading PDF…"}</p>}
    {error && <NotificationMessage kind="error" message={error} />}
    {showPreview && previewUrl && isActive && <section ref={previewRef} tabIndex={-1} id={idPrefix + "-preview"} aria-label={previewLabel} className="manuscript-pdf-preview">
      <div className="manuscript-detail-row"><h3>{previewLabel}</h3><Button size="sm" onClick={close}>Close preview</Button></div>
      <p className="manuscript-detail-note">If your browser cannot display the PDF, use Download PDF above.</p>
      <iframe src={previewUrl} title={"PDF preview: " + fileName} />
    </section>}
  </div>;
}
