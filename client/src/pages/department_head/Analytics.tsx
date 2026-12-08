import { useCallback, useState } from 'react';
import { AnalyticsExport } from '../../components/workspace/AnalyticsExport';
import { HeadContentState, HeadPage, HeadSummary } from '../../components/workspace/HeadUI';
import { HeadAnalyticsChart } from '../../components/workspace/HeadAnalyticsChart';
import { AnalyticsColumnChart, AnalyticsRankedList, AnalyticsStackedBar } from '../../components/workspace/AnalyticsCharts';
import { AdminSelect } from '../../components/admin/AdminUI';
import { Button } from '../../components/ui';
import { AdviserAnalyticsTable, ResearchDomainEditor } from '../../components/workspace/DepartmentAnalyticsSections';
import { StudentSection } from '../../components/student/StudentUI';
import { useAuth } from '../../hooks/useAuth';
import { useHeadResource } from '../../hooks/useHeadResource';
import { useHeadQuery } from '../../hooks/useHeadQuery';
import { getHeadAnalytics } from '../../services/headWorkspaceService';
import type { HeadResource } from '../../types/headWorkspace';
import { Card } from '../../components/ui';
import type { DepartmentAnalyticsData } from '../../types/departmentAnalytics';
import { manuscriptStatusLabels } from '../../utils/studentManuscript';
import type { ManuscriptStatus } from '../../types/studentManuscript';
import './analytics.css';
import { formatReviewTurnaround, monthLabel, rankRows, yearSeries } from '../../utils/departmentAnalytics';

const statusGroups = [
  ['Pending Adviser Review', ['submitted', 'under_adviser_review']],
  ['Adviser Revision Required', ['revision_required']],
  ['Pending Department Head Review', ['adviser_approved', 'under_department_head_review']],
  ['Department Head Revision Required', ['department_head_revision_required']],
  ['Approved', ['approved', 'archived']],
] as const;
const usageSeries = [{ name: 'Views', color: 'var(--primary)' }, { name: 'Downloads', color: '#2a78d6' }];
const percentage =(value: number | null) => value === null ? 'No eligible records' : `${value.toFixed(1)}%`;

export default function Analytics({ resource: supplied }: { resource?: HeadResource<DepartmentAnalyticsData> }) {
  const { token } = useAuth();
  const { query, requestQuery, update, clear } = useHeadQuery();
  const [revision, setRevision] = useState(0);
  const [showAllPrograms, setShowAllPrograms] = useState(false);
  const [showAllStatuses, setShowAllStatuses] = useState(false);
  const { programId, academicYear, from, to } = requestQuery;
  const load = useCallback((signal: AbortSignal) => {
    void revision;
    return getHeadAnalytics(token, { programId, academicYear, from, to }, signal);
  }, [token, programId, academicYear, from, to, revision]);
  const resource = useHeadResource(load, supplied);
  const data = !resource.isLoading && !resource.error ? resource.data : undefined;
  const statuses = data ? statusGroups.map(([label, codes]) => ({ label, count: data.byStatus.filter(row => (codes as readonly string[]).includes(row.label)).reduce((sum, row) => sum + row.count, 0) })) : [];
  const extraStatuses = data?.byStatus.filter(row => !statusGroups.some(([, codes]) => (codes as readonly string[]).includes(row.label)))
    .map(row => ({ ...row, label: manuscriptStatusLabels[row.label as ManuscriptStatus] ?? row.label })) ?? [];
  const statusRows = [...statuses, ...extraStatuses];
  const years = yearSeries(data?.byYear ?? []);
  const hasDomains =data?.byDomain.some(row => row.count > 0 && row.label.trim().toLowerCase() !== 'not recorded');
  return <div className="department-analytics"><HeadPage title="Department analytics" description="Research output, review workload and repository usage in your department." action={<AnalyticsExport data={data} query={requestQuery} />}>
    <StudentSection title="Analytics Filters" className="department-analytics-section analytics-filter-panel">
      <form className="head-controls" onSubmit={event=>event.preventDefault()}>
        <AdminSelect id="analytics-program" label="Program" allLabel="All programs" value={query.programId ?? ''} onChange={value=>update('programId',value)} options={(resource.data?.filters.programs ?? []).map(p=>({value:String(p.id),label:p.name}))} />
        <AdminSelect id="analytics-year" label="Academic year" allLabel="All recorded years" value={query.academicYear ?? ''} onChange={value=>update('academicYear',value)} options={(resource.data?.filters.academicYears ?? []).map(value=>({value,label:value}))} />
        <details className="head-more-filters"><summary>More Filters{(query.from || query.to) ? ' ? Date range active' : ''}</summary><div className="head-controls">
          <div className="submit-field head-field"><label htmlFor="analytics-from">Submitted from</label><input id="analytics-from" type="date" value={query.from ?? ''} onChange={e=>update('from',e.target.value)} /></div>
          <div className="submit-field head-field"><label htmlFor="analytics-to">Submitted through</label><input id="analytics-to" type="date" value={query.to ?? ''} onChange={e=>update('to',e.target.value)} /></div>
        </div></details>
        {(query.programId || query.academicYear || query.from || query.to) && <Button variant="quiet" onClick={clear}>Clear filters</Button>}
      </form>
    </StudentSection>
    <HeadContentState resource={resource} unavailable="Department analytics are unavailable.">
      {data && <>
        <HeadSummary items={[
          { label: 'Total Manuscripts', value: data.overview.totalManuscripts },
          { label: 'Approval Rate', value: percentage(data.overview.approvalRate) },
          { label: 'Revision Rate', value: percentage(data.overview.revisionRate) },
          { label: 'Average Review Time', value: formatReviewTurnaround(data.overview.averageReviewHours) },
        ]} />
        {!data.overview.totalManuscripts && <p className="head-note" role="status">No research records match the selected filters.</p>}
        <div className="student-dashboard-grid head-analytics-grid">
          <StudentSection title="Research output trends" className="department-analytics-section analytics-output-section">
            <AnalyticsColumnChart title="Research output trends" series={[{ name: 'Manuscripts', color: 'var(--primary)' }]} rows={years.rows}
              formatReadout={label => `${label} · manuscripts submitted`} note={years.unrecorded ? `${years.unrecorded} without a recorded submission year.` : undefined} />
          </StudentSection>
          <StudentSection title="Research output by program" className="department-analytics-section analytics-output-section" action={
            <label className="analytics-show-all"><input type="checkbox" checked={showAllPrograms} onChange={event => setShowAllPrograms(event.target.checked)} />Show all programs</label>
          }>
            <HeadAnalyticsChart title="Research output by program" rows={rankRows(data.byProgram.filter(row => showAllPrograms || row.count > 0))} showScale={false} />
          </StudentSection>
          <StudentSection title="Research domain distribution" className="department-analytics-section">
            {hasDomains ? <HeadAnalyticsChart title="Research domain distribution" rows={rankRows(data.byDomain.filter(row => row.count > 0), 6)} showScale={false} /> : <p className="analytics-empty">No research domains recorded{data.overview.totalManuscripts ? ` for ${data.overview.totalManuscripts} manuscripts` : ''}.</p>}
            <ResearchDomainEditor token={token} records={data.unclassified} onSaved={() => setRevision(value => value + 1)} />
          </StudentSection>
          <StudentSection title="Manuscript status distribution" className="department-analytics-section analytics-status-section" action={
            <label className="analytics-show-all"><input type="checkbox" checked={showAllStatuses} onChange={event => setShowAllStatuses(event.target.checked)} />Show all statuses</label>
          }>
            <AnalyticsStackedBar title="Manuscript status distribution" rows={statusRows} showZero={showAllStatuses} />
          </StudentSection>
        </div>
        <StudentSection title="Adviser workload" className="department-analytics-section">
          <AdviserAnalyticsTable rows={data.adviserWorkload} />
        </StudentSection>
        {(data.usage.views > 0 || data.usage.downloads > 0) && <Card className="department-analytics-section analytics-usage-card"><details className="analytics-usage-disclosure"><summary>Repository usage</summary>
          <div className="analytics-usage-content">
          <dl className="analytics-usage-totals"><div><dt>Total manuscript views</dt><dd>{data.usage.views}</dd></div><div><dt>Total manuscript downloads</dt><dd>{data.usage.downloads}</dd></div></dl>
          <div className="analytics-usage-grid">
            <div className="analytics-usage-wide"><h3>Views and downloads by month</h3>
              <AnalyticsColumnChart title="Views and downloads by month" series={usageSeries}
                rows={[...data.usage.byMonth].sort((a, b) => a.label.localeCompare(b.label)).map(row => ({ label: row.label, values: [row.views, row.downloads] }))}
                formatLabel={label => monthLabel(label)} formatReadout={label => monthLabel(label, true)} /></div>
            <div><h3>Most viewed manuscripts</h3><AnalyticsRankedList title="Most viewed manuscripts" unit="views" rows={data.usage.mostViewed} /></div>
            <div><h3>Most downloaded manuscripts</h3><AnalyticsRankedList title="Most downloaded manuscripts" unit="downloads" rows={data.usage.mostDownloaded} /></div>
          </div>
          </div>
        </details></Card>}
      </>}
    </HeadContentState>
  </HeadPage></div>;
}
