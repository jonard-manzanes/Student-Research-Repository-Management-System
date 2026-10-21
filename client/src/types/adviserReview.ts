import type { ManuscriptStatus } from "./studentManuscript";

export type AdviserAbstractSummary = { summary: string };

export type AdviserManuscriptRow = {
  id: number;
  title: string;
  student_id: number;
  student_name: string;
  program_name: string | null;
  department_name: string | null;
  current_version: number;
  submitted_at: string | null;
  status: string;
};

export type AdviserReviewDetail = {
  activeRevision?: import("./revisionDeadline").ActiveRevisionDeadline | null;
  id: number;
  student_id: number;
  title: string;
  abstract: string | null;
  keywords: string | null;
  status: string;
  current_version: number;
  submitted_at: string | null;
  student_first_name: string;
  student_last_name: string;
  student_email: string;
  program_id: number | null;
  department_id: number | null;
  program_name: string | null;
  program_code: string | null;
  department_name: string | null;
  adviser_first_name: string;
  adviser_last_name: string;
  adviser_email: string;
  version_id: number | null;
  version_number: number | null;
  file_name: string | null;
  file_url: string | null;
  version_status: string | null;
  version_created_at: string | null;
  members: Array<{
    id: number;
    first_name: string;
    last_name: string;
    email: string;
    is_lead: number;
  }>;
  versions: Array<{
    id: number;
    version_number: number;
    file_name: string;
    status: string;
    change_summary: string | null;
    created_at: string | null;
  }>;
  similarityReports: Array<{
    id: number;
    similarity_percentage: number | string | null;
    report_file_url: string | null;
    status: string;
    generated_at: string | null;
    created_at: string | null;
  }>;
  reviews: Array<{
    id: number;
    reviewer_role: string;
    reviewer_name: string;
    decision: string;
    remarks: string | null;
    reviewed_at: string | null;
    created_at: string | null;
  }>;
};

export type AdviserDashboardApproved = {
  id: number;
  title: string;
  status: ManuscriptStatus;
  current_version: number;
  student_name: string;
  approved_at: string | null;
};

export type AdviserDashboardActivity = {
  id: string;
  manuscript_id: number;
  title: string;
  kind: "submitted" | "approved" | "revision_required" | "rejected";
  actor_name: string;
  occurred_at: string;
};

export type AdviserDashboardData = {
  summary: { pendingReviews: number; revisionRequests: number; revisionManuscripts?: number; approvedManuscripts: number; assignedStudents: number };
  manuscripts: (AdviserManuscriptRow & { status: "under_adviser_review"; version_created_at: string | null; review_date: string | null; review_date_kind: "submitted" | "uploaded" })[];
  recentlyApproved?: AdviserDashboardApproved[];
  recentActivity?: AdviserDashboardActivity[];
};

export type AdviserAdvisee = {
  is_assigned?: boolean;
  id: number;
  name: string;
  program_name: string | null;
  department_name: string | null;
  manuscripts: { id: number; title: string; status: ManuscriptStatus; latest_version: number | null; author_role: "lead" | "member" }[];
};
export type AdviserAdviseeList = { total: number; students: AdviserAdvisee[] };
export type AdviserAssignedManuscript = {
  id: number;
  title: string | null;
  status: ManuscriptStatus | null;
  latest_version: number | null;
  program_name: string | null;
  members: (Pick<AdviserAdvisee, "id" | "name"> & {
    author_role: AdviserAdvisee["manuscripts"][number]["author_role"] | null;
  })[];
};
export type AdviseeStatusFilter = "all" | "none" | ManuscriptStatus;

export type AdviserHistoryDecision = "approved" | "revision_required";
export type AdviserHistoryQuery = { search: string; decision: "all" | AdviserHistoryDecision; sort: "newest" | "oldest"; page: number; pageSize: number };
export type AdviserHistoryRecord = { id: number; reviewed_version_id: number; manuscript_id: number | null; title: string | null; student_name: string | null; version_number: number | null; review_date: string | null; decision: AdviserHistoryDecision; remarks: string | null; file_name: string | null; version_created_at: string | null; can_access_pdf: boolean | 0 | 1 };
export type AdviserHistoryList = { items: AdviserHistoryRecord[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } };
export type AdviserHistoryGroup = {
  key: string;
  manuscript_id: number | null;
  title: string | null;
  reviews: AdviserHistoryRecord[];
};
export type AdviserHistoryDetail = AdviserHistoryRecord & { activeRevision?: import("./revisionDeadline").ActiveRevisionDeadline | null; revisions: { id: number; due_date: string | null; status: string }[] };
