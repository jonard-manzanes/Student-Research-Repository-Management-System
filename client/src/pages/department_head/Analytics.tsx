import { HeadContentState, HeadPage, HeadSummary } from "../../components/workspace/HeadUI";
import { StudentEmptyState, StudentSection } from "../../components/student/StudentUI";
import type { HeadResource } from "../../types/headWorkspace";
import type { StudentManuscriptDetail } from "../../types/studentManuscript";
import { headManuscriptGroups } from "../../utils/headWorkspace";

export default function Analytics({ resource }: { resource?: HeadResource<StudentManuscriptDetail[]> }) {
  const manuscripts = !resource?.isLoading && !resource?.error ? resource?.data : undefined;
  return <HeadPage title="Department analytics" description="Research distribution by program, submission year, and review status.">
    <HeadSummary items={[
      { label: "Manuscripts", value: manuscripts?.length },
      { label: "Programs represented", value: manuscripts ? new Set(manuscripts.map(item => item.program_name?.trim()).filter(Boolean)).size : undefined },
      { label: "Awaiting final review", value: manuscripts?.filter(item => item.status === "under_department_head_review").length },
      { label: "Approved", value: manuscripts?.filter(item => item.status === "approved").length },
    ]} />
    <HeadContentState resource={resource} unavailable="Department analytics are unavailable because research records have not been provided.">
      {!manuscripts?.length ? <StudentSection title="Research distribution"><StudentEmptyState title="No research data">No manuscript records are available to summarize.</StudentEmptyState></StudentSection> :
        <div className="head-analytics-grid">{([
          { key: "program", title: "Research by program" }, { key: "year", title: "Research by submission year" }, { key: "status", title: "Manuscript status" },
        ] as const).map(group => {
          const rows = headManuscriptGroups(manuscripts, group.key);
          const maximum = Math.max(...rows.map(row => row.count));
          return <StudentSection key={group.key} title={group.title}>
            <ul className="head-chart" aria-label={group.title}>{rows.map(row => <li key={row.label}>
              <div className="head-chart-label"><span>{row.label}</span><strong>{row.count}</strong></div>
              <div className="head-chart-track" aria-hidden="true"><span style={{ width: (row.count / maximum * 100) + "%" }} /></div>
            </li>)}</ul>
          </StudentSection>;
        })}</div>}
    </HeadContentState>
  </HeadPage>;
}
