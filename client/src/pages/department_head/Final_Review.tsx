import { useCallback } from "react";
import { Link } from "react-router";
import { HeadPage } from "../../components/workspace/HeadUI";
import { HeadManuscriptCollection } from "../../components/workspace/HeadManuscriptCollection";
import { StudentSection } from "../../components/student/StudentUI";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { useHeadQuery } from "../../hooks/useHeadQuery";
import { getHeadManuscripts } from "../../services/headWorkspaceService";
import type { HeadResource, HeadManuscriptList } from "../../types/headWorkspace";

export default function Final_Review({ resource: supplied }: { resource?: HeadResource<HeadManuscriptList> }) {
  const { token } = useAuth();
  const { query, requestQuery, update, clear } = useHeadQuery();
  const load = useCallback((signal: AbortSignal) => getHeadManuscripts(token, { ...requestQuery, status: "under_department_head_review" }, signal), [token, requestQuery]);
  const resource = useHeadResource(load, supplied);
  return <HeadPage title="Pending final approvals" description="Manuscripts awaiting department head review."
    action={<Link className="student-text-link" to="/head/manuscripts">All manuscripts</Link>}>
    <StudentSection title="Final review queue"><HeadManuscriptCollection resource={resource} query={{ ...query, status: "under_department_head_review" }} update={update} clear={clear} finalReviewsOnly /></StudentSection>
  </HeadPage>;
}
