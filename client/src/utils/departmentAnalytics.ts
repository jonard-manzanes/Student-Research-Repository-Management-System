import type { DepartmentAnalyticsData } from '../types/departmentAnalytics';
import type { HeadChartRow } from '../types/headWorkspace';

export function formatReviewTurnaround(hours: number | null) {
  if (hours === null) return 'Not recorded';
  if (hours < 1) return `${(hours * 60).toFixed(1)} minutes`;
  return hours < 24 ? `${hours.toFixed(1)} hours` : `${(hours / 24).toFixed(1)} days`;
}
export type AdviserSort = 'name' | 'totalManuscripts' | 'pendingReviews';
export function sortAdviserWorkload(rows: DepartmentAnalyticsData['adviserWorkload'], sort: AdviserSort, ascending: boolean) {
  return [...rows].sort((a, b) => (ascending ? 1 : -1) * (sort === 'name' ? a.name.localeCompare(b.name) : a[sort] - b[sort]) || a.id - b.id);
}

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function monthLabel(value: string, withYear = false) {
  const [year, month] = value.split('-');
  const name = monthNames[Number(month) - 1];
  return !name ? value : withYear ? `${name} ${year}` : name;
}

/** Numeric years in order, with missing years filled in as zero. */
export function yearSeries(rows: HeadChartRow[]) {
  const counts = new Map<number, number>();
  let unrecorded = 0;
  for (const row of rows) {
    if (/^\d{4}$/.test(row.label)) counts.set(Number(row.label), (counts.get(Number(row.label)) ?? 0) + row.count);
    else unrecorded += row.count;
  }
  const years = [...counts.keys()];
  if (!years.length) return { rows: [], unrecorded };
  const first = Math.min(...years);
  return {
    rows: Array.from({ length: Math.max(...years) - first + 1 }, (_, index) => ({ label: String(first + index), values: [counts.get(first + index) ?? 0] })),
    unrecorded,
  };
}

/** Largest first; past `limit`, the tail folds into "Other". */
export function rankRows(rows: HeadChartRow[], limit?: number) {
  const sorted = [...rows].sort((a, b) => b.count - a.count);
  if (!limit || sorted.length <= limit + 1) return sorted;
  return [...sorted.slice(0, limit), { label: 'Other', count: sorted.slice(limit).reduce((sum, row) => sum + row.count, 0) }];
}
