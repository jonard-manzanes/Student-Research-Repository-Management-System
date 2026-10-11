import { Button, LoadingState } from "../ui";
import { NotificationMessage } from "../Notifications";
import { useCallback, useEffect, useEffectEvent } from "react";
import { useManuscriptPdf } from "../../hooks/useManuscriptPdf";
import { getHeadManuscriptPdf } from "../../services/headWorkspaceService";
import { ManuscriptPdf } from "../student/ManuscriptPdf";
import type { HeadManuscriptDetail } from "../../types/headWorkspace";

export function HeadVersionPdf({ manuscriptId, version, token, repository, review = false, compact = false }: {
  manuscriptId: number; version: HeadManuscriptDetail["versions"][number]; token: string | null; repository: boolean; review?: boolean; compact?: boolean;
}) {
  const load = useCallback((session: string | null, id: number, signal?: AbortSignal) => getHeadManuscriptPdf(session, id, version.id, repository, signal), [version.id, repository]);
  const pdf = useManuscriptPdf(token, manuscriptId, version.file_name, version.id, load);
  const preview = useEffectEvent(() => { void pdf.loadPdf("preview"); });
  useEffect(() => {
    if (!review || !version.file_name) return;
    let active = true;
    void Promise.resolve().then(() => { if (active) preview(); });
    return () => { active = false; };
  }, [review, token, manuscriptId, version.id, version.file_name]);
  if (review) return <>
    <div className="review-section-heading" style={{ flexDirection: "row", alignItems: "flex-start" }}><div className="min-w-0 flex-1"><h2>PDF manuscript</h2><p title={version.file_name}>{version.file_name}</p></div><div className="head-pdf-header-controls"><Button size="sm" className="shrink-0" disabled={pdf.loading !== null || !version.file_name} onClick={() => void pdf.loadPdf("download")}>Download PDF</Button></div></div>
    {pdf.error && <NotificationMessage kind="error" message={pdf.error} />}
    {!version.file_name ? <p className="head-detail-empty">No PDF is recorded for this version.</p> : pdf.previewUrl ? <iframe className="review-pdf-frame" src={pdf.previewUrl + "#toolbar=0&navpanes=0&view=FitH"} title={"PDF preview: " + version.file_name} /> : !pdf.error ? <LoadingState label="Loading PDF preview" /> : <p className="review-muted">PDF preview unavailable. <Button size="sm" onClick={() => void pdf.loadPdf("preview")}>Try again</Button></p>}
  </>;
  return <ManuscriptPdf compact={compact} fileName={version.file_name} pdf={pdf} idPrefix={"head-version-" + version.id} previewLabel={"Version " + version.version_number + " PDF preview"} />;
}
