import { useCallback } from "react";
import { HeadContentState, HeadPage, HeadSummary } from "../../components/workspace/HeadUI";
import { HeadReportFilters } from "../../components/workspace/HeadReportFilters";
import { StudentEmptyState, StudentSection } from "../../components/student/StudentUI";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { useHeadQuery } from "../../hooks/useHeadQuery";
import { getHeadAnalytics } from "../../services/headWorkspaceService";
import type { HeadAnalyticsData, HeadResource } from "../../types/headWorkspace";
import { manuscriptStatusLabels } from "../../utils/studentManuscript";
import type { ManuscriptStatus } from "../../types/studentManuscript";

export default function Analytics({ resource: supplied }: { resource?: HeadResource<HeadAnalyticsData> }) {
  const { token } = useAuth();
  const { query, requestQuery, update, clear } = useHeadQuery();
  const load = useCallback((signal: AbortSignal) => getHeadAnalytics(token, requestQuery, signal), [token, requestQuery]);
  const resource = useHeadResource(load, supplied);
  const data = !resource.isLoading && !resource.error ? resource.data : undefined;
  return <HeadPage title="Department analytics" description="Research distribution by program, submission year, and review status.">
    <StudentSection title="Analytics filters"><HeadReportFilters filters={resource.data?.filters} query={query} update={update} clear={clear} /></StudentSection>
    <HeadSummary items={[
      { label: "Manuscripts", value: data?.summary.totalManuscripts },
      { label: "Programs represented", value: data?.byProgram.filter(row => row.label !== "Program not recorded").length },
      { label: "Awaiting final review", value: data?.summary.pendingFinalReviews },
      { label: "Approved", value: data?.summary.approvedManuscripts },
    ]} />
    <HeadContentState resource={resource} unavailable="Department analytics are unavailable.">
      {!data?.summary.totalManuscripts ? <StudentSection title="Research distribution"><StudentEmptyState title="No research data">No manuscript records match the selected filters.</StudentEmptyState></StudentSection> : <>
        <div className="head-analytics-grid">{[
          { title: "Research by program", rows: data.byProgram }, { title: "Research by submission year", rows: data.byYear },
          { title: "Manuscript status", rows: data.byStatus.map(row => ({ ...row, label: manuscriptStatusLabels[row.label as ManuscriptStatus] ?? row.label })) },
          { title: "Department research", rows: data.byDepartment }, { title: "Research keywords", rows: data.byKeyword },
          { title: "Submission trend", rows: data.submissionTrend }, { title: "Approval trend", rows: data.approvalTrend },
          { title: "Adviser pending reviews", rows: data.adviserWorkload.map(adviser => ({ id: adviser.id, label: adviser.name, count: adviser.pendingReviews })) },
        ].map(group => {
          const maximum = Math.max(1, ...group.rows.map(row => row.count));
          return <StudentSection key={group.title} title={group.title}>
            {!group.rows.length ? <p className="head-note">No recorded data for this metric.</p> :
              <ul className="head-chart" aria-label={group.title}>{group.rows.map(row => <li key={row.id ?? row.label}>
                <div className="head-chart-label"><span>{row.label}</span><strong>{row.count}</strong></div>
                <div className="head-chart-track" aria-hidden="true"><span style={{ width: (row.count / maximum * 100) + "%" }} /></div>
              </li>)}</ul>}
          </StudentSection>;
        })}</div>
        <p className="head-note">{data.missingMetrics.join(" ")}</p>
      </>}
    </HeadContentState>
  </HeadPage>;
}
