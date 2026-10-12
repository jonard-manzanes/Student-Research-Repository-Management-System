import type { HeadFilters, HeadPagination, HeadQuery } from './headWorkspace';
export type ResearchReportType = 'output' | 'accreditation' | 'workload' | 'review' | 'usage';
export type ReportingPeriod = 'all' | 'current_year' | 'previous_year' | 'custom';
export type ResearchReportQuery = HeadQuery & { period?: ReportingPeriod; reportId?: string };
export type ReportTable = { title: string; columns: { key: string; label: string; width: number; format: 'text' | 'date' | 'number' }[]; rows: { id: number; cells: (string | number | null)[] }[] };
export type ResearchReportData = {
  reportId: string; reportType: ResearchReportType; reportTitle: string; periodLabel: string;
  department: { id: number; name: string }; generatedAt: string; filters: HeadFilters; appliedFilters: ResearchReportQuery;
  metrics: { label: string; value: number }[]; detailTable: ReportTable; secondaryTables: ReportTable[]; pagination: HeadPagination;
};
