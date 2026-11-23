import type { StudentDashboardData, StudentManuscript, StudentManuscriptDetail, ManuscriptStatus } from "./studentManuscript";

export type HeadResource<T> = { data?: T; isLoading?: boolean; error?: string; onRetry?: () => void };
export type HeadPagination = { page: number; pageSize: number; total: number; totalPages: number };
export type HeadFilters = { programs: { id: number; name: string }[]; statuses: ManuscriptStatus[]; academicYears: string[]; years: number[] };
export type HeadQuery = { search?: string; status?: string; programId?: string; academicYear?: string; from?: string; to?: string; year?: string; page?: number; pageSize?: number; type?: string };
export type HeadManuscript = StudentManuscript & Pick<StudentManuscriptDetail, "abstract" | "keywords" | "members" | "approved_at" | "archived_at"> & {
  department_head_id: number | null; academic_year: string | null; research_type: string | null; research_year: number | null;
  permissions: StudentManuscript["permissions"] & { canReview: boolean };
};
export type HeadManuscriptList = { items: HeadManuscript[]; pagination: HeadPagination; filters: HeadFilters };
export type HeadManuscriptDetail = Omit<StudentManuscriptDetail, "versions" | "permissions"> & {
  activeRevision?: import("./revisionDeadline").ActiveRevisionDeadline | null;
  department_head_id: number | null; academic_year: string | null; research_type: string | null;
  versions: (StudentManuscriptDetail["versions"][number] & { uploaded_by_name: string | null })[];
  similarityReports: { id: number; manuscript_version_id: number; similarity_percentage: number | string | null; status: string; generated_at: string | null; created_at: string | null }[];
  permissions: StudentManuscript["permissions"] & { canReview: boolean };
  repositoryAccess: "Institutional" | null; publicationStatus: null;
};
export type HeadSummaryData = { totalManuscripts: number; activeManuscripts: number; pendingFinalReviews: number; approvedManuscripts: number; archivedManuscripts: number; revisionRequests: number };
export type HeadAdviserWorkload = { id: number; name: string; totalManuscripts: number; assignedStudents: number; pendingReviews: number; oldestPendingReviewAt: string | null; revisionRequests: number; has_photo?: boolean; online?: boolean };
export type HeadDashboardData = { department: { id: number; name: string }; summary: HeadSummaryData; attention: HeadManuscript[]; adviserWorkload: HeadAdviserWorkload[]; activity: StudentDashboardData["updates"]; unreadCount: number };
export type HeadChartRow = { id?: number | null; label: string; count: number };
export type HeadAnalyticsData = {
  department: { id: number; name: string }; summary: HeadSummaryData; filters: HeadFilters;
  byProgram: HeadChartRow[]; byYear: HeadChartRow[]; byDepartment: HeadChartRow[]; byStatus: HeadChartRow[]; byKeyword: HeadChartRow[];
  submissionTrend: HeadChartRow[]; approvalTrend: HeadChartRow[]; adviserWorkload: HeadAdviserWorkload[]; missingMetrics: string[];
};
export type HeadReportData = HeadAnalyticsData & { approvedByProgram: HeadChartRow[]; generatedAt: string; appliedFilters: HeadQuery };
export type HeadNotification = StudentDashboardData["updates"][number] & { id: number; type: string | null };
export type HeadNotificationList = { items: HeadNotification[]; pagination: HeadPagination; unreadCount: number };
export type HeadProfileData = { id: number; first_name: string; last_name: string; email: string; role: "department_head"; department_id: number; department_name: string };

export type AdviserAccountRequest = { id: number; name: string; email: string; department_id: number; department_name: string; created_at: string };
