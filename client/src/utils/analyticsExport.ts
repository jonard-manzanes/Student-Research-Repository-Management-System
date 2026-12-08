import type { DepartmentAnalyticsData } from '../types/departmentAnalytics';
import type { HeadQuery } from '../types/headWorkspace';
import { repositoryStatusLabel } from './adminRepository';

export const analyticsExportSections = [
  { id: 'overview', label: 'Overview metrics' },
  { id: 'years', label: 'Research output by year' },
  { id: 'programs', label: 'Research output by program' },
  { id: 'domains', label: 'Research domain distribution' },
  { id: 'statuses', label: 'Manuscript status distribution' },
  { id: 'advisers', label: 'Adviser workload' },
  { id: 'usage', label: 'Repository views and downloads' },
] as const;
export type AnalyticsExportSection = typeof analyticsExportSections[number]['id'];

function csvCell(value: string | number | null) {
  // Treat spreadsheet formulas as text, including untrusted names and titles.
  const text = value === null ? '' : String(value);
  const safe = typeof value === 'string' && /^[\s]*[=+\-@]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function buildAnalyticsCsv(data: DepartmentAnalyticsData, selected: AnalyticsExportSection[], query: HeadQuery, generatedAt = new Date()) {
  if (!selected.length) throw new Error('Select at least one data section.');
  const rows: (string | number | null)[][] = [['Section', 'Item', 'Metric', 'Value']];
  const add = (section: string, item: string, metric: string, value: string | number | null) => rows.push([section, item, metric, value]);
  add('Export scope', 'Department', 'Name', data.department.name);
  add('Export scope', 'Generated at', 'UTC', generatedAt.toISOString());
  add('Export scope', 'Program', 'Filter', query.programId ? data.filters.programs.find(p => String(p.id) === String(query.programId))?.name ?? query.programId : 'All programs');
  add('Export scope', 'Academic year', 'Filter', query.academicYear || 'All recorded years');
  add('Export scope', 'Submitted from', 'Filter', query.from || 'No start date');
  add('Export scope', 'Submitted through', 'Filter', query.to || 'No end date');
  if (selected.includes('overview')) {
    add('Overview', 'Manuscripts', 'Total', data.overview.totalManuscripts);
    add('Overview', 'Approval rate', 'Percent', data.overview.approvalRate);
    add('Overview', 'Revision rate', 'Percent', data.overview.revisionRate);
    add('Overview', 'Average review time', 'Hours', data.overview.averageReviewHours);
    add('Overview', 'Timed reviews', 'Count', data.overview.timedReviews);
  }
  for (const [id, title, values] of [
    ['years', 'Research output by year', data.byYear],
    ['programs', 'Research output by program', data.byProgram],
    ['domains', 'Research domains', data.byDomain],
    ['statuses', 'Manuscript statuses', data.byStatus],
  ] as const) {
    if (selected.includes(id)) {
      if (!values.length) add(title, 'No recorded data', 'Count', null);
      for (const row of values) add(title, id === 'statuses' ? repositoryStatusLabel(row.label) : row.label, 'Manuscripts', row.count);
    }
  }
  if (selected.includes('advisers')) {
    if (!data.adviserWorkload.length) add('Adviser workload', 'No recorded data', 'Count', null);
    for (const row of data.adviserWorkload) {
      for (const [label, value] of [
        ['Assigned manuscripts', row.totalManuscripts], ['Pending reviews', row.pendingReviews],
        ['Completed reviews', row.completedReviews], ['Revision requests', row.revisionRequests],
        ['Average turnaround (hours)', row.averageReviewHours],
      ] as const) add('Adviser workload', row.name, label, value);
    }
  }
  if (selected.includes('usage')) {
    add('Repository usage', 'All manuscripts', 'Views', data.usage.views);
    add('Repository usage', 'All manuscripts', 'Downloads', data.usage.downloads);
    for (const row of [...data.usage.byMonth].sort((a, b) => a.label.localeCompare(b.label))) {
      add('Monthly usage', row.label, 'Views', row.views);
      add('Monthly usage', row.label, 'Downloads', row.downloads);
    }
    for (const row of data.usage.mostViewed) add('Most viewed manuscripts', row.label, 'Views', row.count);
    for (const row of data.usage.mostDownloaded) add('Most downloaded manuscripts', row.label, 'Downloads', row.count);
  }
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
