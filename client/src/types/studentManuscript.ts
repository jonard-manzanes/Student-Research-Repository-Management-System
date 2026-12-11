export type ManuscriptStatus =
  | "draft" | "submitted" | "under_adviser_review" | "revision_required"
  | "adviser_approved" | "under_department_head_review" | "department_head_revision_required"
  | "approved" | "archived" | "rejected";

export type StudentManuscript = {
  id: number;
  student_id: number;
  title: string;
  status: ManuscriptStatus;
  current_version: number;
  submitted_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  adviser_name: string | null;
  adviser_id: number | null;
  department_name: string | null;
  department_id: number | null;
  program_name: string | null;
  program_id: number | null;
  file_name: string | null;
  permissions: { canEditDraft: boolean; canResubmit?: boolean; revisionRequestId?: number | null };
};
export type ManuscriptListQuery = {
  search: string;
  status: "all" | "draft" | "review" | "revision" | "approved" | "archived" | "rejected";
  sort: "updated" | "newest" | "oldest" | "title";
  page: number;
  pageSize: number;
};
export type StudentManuscriptList = {
  items: StudentManuscript[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};
export type ManuscriptRevisionInput = { pdf: File; response: string; revisionId: number; currentVersion: number };
export type ManuscriptRevisionResult = { manuscriptId: number; current_version: number; status: ManuscriptStatus };

export type StudentRevision = {
  manuscript_version_id?: number;
  requested_by?: number;
  reviewer_name?: string | null;
  id: number;
  reviewer_role: "adviser" | "department_head";
  remarks: string;
  due_date: string | null;
  status: "pending" | "submitted" | "resolved" | "overdue";
  created_at: string | null;
};
export type StudentManuscriptDetail = StudentManuscript & {
  abstract: string | null;
  keywords: string | null;
  approved_at: string | null;
  archived_at: string | null;
  members: { id: number | null; first_name: string; middle_initial?: string | null; last_name: string; author_name?: string | null; is_lead: number }[];
  versions: { id: number; version_number: number; file_name: string; status: string; change_summary: string | null; created_at: string | null }[];
  reviews: { id: number; reviewer_id?: number; reviewer_role: "adviser" | "department_head"; reviewer_name: string; decision: string; remarks: string | null; reviewed_at: string | null; created_at: string | null; version_number: number }[];
  revisions: StudentRevision[];
};
export type StudentDashboardData = {
  summary: { total: number; submitted: number; drafts: number; pendingReviews: number; requiringRevision: number; approved: number; archived: number; rejected: number };
  requiredActions: (Pick<StudentManuscript, "id" | "title" | "status" | "student_id" | "permissions"> & {
    remarks: string | null; due_date: string | null; reviewer_role: "adviser" | "department_head" | null;
  })[];
  recentManuscripts: StudentManuscript[];
  updates: { event_id: string; manuscript_id: number | null; title: string; description: string; created_at: string | null; is_read: number | null }[];
};

export type NotificationFilter = "all" | "unread" | "read";

export type ManuscriptProgressStep = {
  label: string;
  state: "completed" | "current" | "upcoming" | "revision";
  status: string;
  isActive?: boolean;
};
export type ManuscriptFeedbackEntry = {
  key: string;
  review?: StudentManuscriptDetail["reviews"][number];
  revision?: StudentRevision;
};
