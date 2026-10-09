import { HeadPage } from "../../components/workspace/HeadUI";
import { HeadManuscriptCollection } from "../../components/workspace/HeadManuscriptCollection";
import { StudentSection } from "../../components/student/StudentUI";
import type { HeadResource } from "../../types/headWorkspace";
import type { StudentManuscriptDetail } from "../../types/studentManuscript";

export default function Manuscripts({ resource }: { resource?: HeadResource<StudentManuscriptDetail[]> }) {
  return <HeadPage title="Department manuscripts" description="Review manuscript progress and department decisions.">
    <StudentSection title="Manuscripts"><HeadManuscriptCollection resource={resource} /></StudentSection>
  </HeadPage>;
}
