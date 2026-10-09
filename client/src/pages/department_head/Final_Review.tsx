import { Link } from "react-router";
import { HeadPage } from "../../components/workspace/HeadUI";
import { HeadManuscriptCollection } from "../../components/workspace/HeadManuscriptCollection";
import { StudentSection } from "../../components/student/StudentUI";
import type { HeadResource } from "../../types/headWorkspace";
import type { StudentManuscriptDetail } from "../../types/studentManuscript";

export default function Final_Review({ resource }: { resource?: HeadResource<StudentManuscriptDetail[]> }) {
  return <HeadPage title="Pending final approvals" description="Manuscripts awaiting department head review."
    action={<Link className="student-text-link" to="/head/manuscripts">All manuscripts</Link>}>
    <StudentSection title="Final review queue"><HeadManuscriptCollection resource={resource} finalReviewsOnly /></StudentSection>
  </HeadPage>;
}
