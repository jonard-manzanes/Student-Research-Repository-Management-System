import { Link } from "react-router";
import { Breadcrumbs } from "../../components/Breadcrumbs";
import { HeadContentState, HeadPage } from "../../components/workspace/HeadUI";
import { StudentSection } from "../../components/student/StudentUI";
import { ManuscriptResearch } from "../../components/student/ManuscriptResearch";
import type { HeadResource } from "../../types/headWorkspace";
import type { StudentManuscriptDetail } from "../../types/studentManuscript";
import { headManuscriptAuthors } from "../../utils/headWorkspace";
import { formatManuscriptDate, manuscriptStatusLabels, manuscriptStatusTone } from "../../utils/studentManuscript";

export default function HeadManuscriptDetail({ resource }: { resource?: HeadResource<StudentManuscriptDetail> }) {
  const manuscript = !resource?.isLoading && !resource?.error ? resource?.data : undefined;
  return <HeadPage title={manuscript?.title ?? "Manuscript Details"}
    headerContent={manuscript ? <div className="head-detail-metadata">
      <span className={"status-badge status-" + manuscriptStatusTone(manuscript.status)}>{manuscriptStatusLabels[manuscript.status]}</span>
      <span>Latest version: v{manuscript.current_version}</span>
    </div> : undefined}>
    <Breadcrumbs items={[{ label: "Department manuscripts", to: "/head/manuscripts" }, { label: "Manuscript Details" }]} />
    <HeadContentState resource={resource} unavailable="This manuscript's details and review actions are not available in the department workspace.">
      {manuscript && <>
        <StudentSection title="Manuscript information">
          <dl className="head-detail-grid">
            <div className="head-detail-authors"><dt>Research members</dt><dd>{headManuscriptAuthors(manuscript) || "No member records available"}</dd></div>
            <div><dt>Adviser</dt><dd>{manuscript.adviser_name || "Not recorded"}</dd></div>
            <div><dt>Program</dt><dd>{manuscript.program_name || "Not recorded"}</dd></div>
            <div><dt>Department</dt><dd>{manuscript.department_name || "Not recorded"}</dd></div>
            <div><dt>Original submission</dt><dd>{formatManuscriptDate(manuscript.submitted_at)}</dd></div>
          </dl>
        </StudentSection>
        <StudentSection title="Research information"><ManuscriptResearch abstract={manuscript.abstract} keywords={manuscript.keywords} /></StudentSection>
        <StudentSection title="Department review">
          <p className="head-note">PDF access, similarity reports, and final decision actions are not available in this workspace.</p>
        </StudentSection>
      </>}
    </HeadContentState>
    <Link className="student-text-link" to="/head/manuscripts">Back to manuscripts</Link>
  </HeadPage>;
}
