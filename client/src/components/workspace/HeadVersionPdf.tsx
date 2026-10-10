import { useCallback } from "react";
import { useManuscriptPdf } from "../../hooks/useManuscriptPdf";
import { getHeadManuscriptPdf } from "../../services/headWorkspaceService";
import { ManuscriptPdf } from "../student/ManuscriptPdf";
import type { HeadManuscriptDetail } from "../../types/headWorkspace";

export function HeadVersionPdf({ manuscriptId, version, token, repository }: {
  manuscriptId: number; version: HeadManuscriptDetail["versions"][number]; token: string | null; repository: boolean;
}) {
  const load = useCallback((session: string | null, id: number, signal?: AbortSignal) => getHeadManuscriptPdf(session, id, version.id, repository, signal), [version.id, repository]);
  const pdf = useManuscriptPdf(token, manuscriptId, version.file_name, version.id, load);
  return <ManuscriptPdf fileName={version.file_name} pdf={pdf} idPrefix={"head-version-" + version.id} previewLabel={"Version " + version.version_number + " PDF preview"} />;
}
