import type { HeadManuscriptDetail } from "../../types/headWorkspace";
import { HeadVersionPdf } from "./HeadVersionPdf";

export function HeadManuscriptPdf({ manuscript, token }: { manuscript: HeadManuscriptDetail; token: string | null }) {
  const latest = [...manuscript.versions].sort((left, right) => right.version_number - left.version_number || right.id - left.id)[0];
  if (!latest) return <><h2>PDF manuscript</h2><p className="head-detail-empty">No manuscript versions recorded.</p></>;
  return <HeadVersionPdf manuscriptId={manuscript.id} version={latest} token={token} repository={false} review />;
}
