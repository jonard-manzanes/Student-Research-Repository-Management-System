import { useCallback } from "react";
import { HeadPage } from "../../components/workspace/HeadUI";
import { HeadManuscriptCollection } from "../../components/workspace/HeadManuscriptCollection";
import { StudentSection } from "../../components/student/StudentUI";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { useHeadQuery } from "../../hooks/useHeadQuery";
import { getHeadManuscripts } from "../../services/headWorkspaceService";
import type { HeadResource, HeadManuscriptList } from "../../types/headWorkspace";

export default function Manuscripts({ resource: supplied }: { resource?: HeadResource<HeadManuscriptList> }) {
  const { token } = useAuth();
  const { query, requestQuery, update, clear } = useHeadQuery();
  const load = useCallback((signal: AbortSignal) => getHeadManuscripts(token, requestQuery, signal), [token, requestQuery]);
  const resource = useHeadResource(load, supplied);
  return <HeadPage title="Department manuscripts" description="Review manuscript progress and department decisions.">
    <StudentSection title="Manuscripts"><HeadManuscriptCollection resource={resource} query={query} update={update} clear={clear} /></StudentSection>
  </HeadPage>;
}
