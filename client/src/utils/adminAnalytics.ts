import type { AnalyticsFilters, AnalyticsRow } from '../types/adminAnalytics';
export type DepartmentSort = 'name'|'programs'|'students'|'advisers'|'submitted'|'approved'|'pending'|'returned'|'approvalRate';
export function analyticsDateError(filters:AnalyticsFilters) {
  return filters.from && filters.to && filters.from > filters.to ? 'Start date must not be after end date.' : '';
}
export function performanceRows(rows:AnalyticsRow[],search:string,sort:DepartmentSort,direction:'asc'|'desc') {
  const sign = direction==='asc'?1:-1;
  return rows.filter(r=>r.name.toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>{
    const order = sort==='name'?a.name.localeCompare(b.name):a[sort]-b[sort];
    return sign*order || a.name.localeCompare(b.name) || a.id-b.id;
  });
}
