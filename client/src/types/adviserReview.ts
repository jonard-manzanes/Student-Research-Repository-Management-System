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
