import type { DepartmentAnalyticsData } from '../types/departmentAnalytics';

export function formatReviewTurnaround(hours: number | null) {
  if (hours === null) return 'Not recorded';
  if (hours < 1) return `${(hours * 60).toFixed(1)} minutes`;
  return hours < 24 ? `${hours.toFixed(1)} hours` : `${(hours / 24).toFixed(1)} days`;
}
export type AdviserSort = 'name' | 'totalManuscripts' | 'pendingReviews';
export function sortAdviserWorkload(rows: DepartmentAnalyticsData['adviserWorkload'], sort: AdviserSort, ascending: boolean) {
  return [...rows].sort((a, b) => (ascending ? 1 : -1) * (sort === 'name' ? a.name.localeCompare(b.name) : a[sort] - b[sort]) || a.id - b.id);
}
