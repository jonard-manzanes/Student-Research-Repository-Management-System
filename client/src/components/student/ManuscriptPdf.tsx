import { useEffect, useRef } from "react";
import { Button } from "../ui";
import { useAuth } from "../../hooks/useAuth";
import { useManuscriptPdf } from "../../hooks/useManuscriptPdf";

export function ManuscriptPdf({ manuscriptId, fileName, idPrefix = "manuscript-pdf" }: { manuscriptId: number; fileName: string; idPrefix?: string }) {
  const { token } = useAuth();
  const { previewUrl, loading, error, loadPdf, closePreview } = useManuscriptPdf(token, manuscriptId, fileName);
  const previewRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (previewUrl) previewRef.current?.focus();
  }, [previewUrl]);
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
    {previewUrl && <section ref={previewRef} tabIndex={-1} id={idPrefix + "-preview"} aria-label="Latest manuscript PDF preview" className="manuscript-pdf-preview">
      <div className="manuscript-detail-row"><h3>Latest PDF preview</h3><Button size="sm" onClick={close}>Close preview</Button></div>
      <p className="manuscript-detail-note">If your browser cannot display the PDF, use Download PDF above.</p>
      <iframe src={previewUrl} title={"PDF preview: " + fileName} />
    </section>}
  </div>;
}
