import { useEffect, useRef } from "react";
import { Button } from "../ui";
import type { useManuscriptPdf } from "../../hooks/useManuscriptPdf";

export function ManuscriptPdf({ fileName, pdf, isActive = true, idPrefix = "manuscript-pdf", previewLabel = "Latest PDF preview" }: { fileName: string; pdf: ReturnType<typeof useManuscriptPdf>; isActive?: boolean; idPrefix?: string; previewLabel?: string }) {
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
      <Button variant="primary" disabled={loading !== null} onClick={() => void loadPdf("download")}>{loading === "download" ? "Downloading…" : "Download PDF"}</Button>
      <button className="button button-secondary button-md" type="button" ref={triggerRef} disabled={loading !== null && !previewUrl} onClick={() => previewUrl ? close() : void loadPdf("preview")} aria-controls={idPrefix + "-preview"} aria-expanded={Boolean(previewUrl)}>{previewUrl ? "Close PDF preview" : loading === "preview" ? "Loading preview…" : "Preview PDF"}</button>
    </div>
    {loading && <p role="status" className="manuscript-detail-note">{loading === "preview" ? "Loading secure PDF preview…" : "Downloading PDF…"}</p>}
    {error && <p className="submit-field-error" role="alert">{error}</p>}
    {previewUrl && isActive && <section ref={previewRef} tabIndex={-1} id={idPrefix + "-preview"} aria-label={previewLabel} className="manuscript-pdf-preview">
      <div className="manuscript-detail-row"><h3>{previewLabel}</h3><Button size="sm" onClick={close}>Close preview</Button></div>
      <p className="manuscript-detail-note">If your browser cannot display the PDF, use Download PDF above.</p>
      <iframe src={previewUrl} title={"PDF preview: " + fileName} />
    </section>}
  </div>;
}
