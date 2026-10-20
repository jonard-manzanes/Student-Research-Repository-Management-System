export interface HistoricalMetadata {
  title: string; abstract: string; keywords: string[]; authors: string[];
  adviserName: string; headName: string; researchYear: number; departmentId: number; programId: number;
  sourceInformation: string; approvalEvidence: string; publicationAuthorized: boolean;
  accessLevel: 'institutional' | 'public_metadata' | 'public';
}
export interface RepositoryAdminRecord {
  id: number; title: string; abstract: string; keywords: string[]; authors: string[];
  source_type: 'student_submission' | 'historical_import'; status: string; created_at: string;
  adviser_name: string | null; head_name: string | null; research_year: number | null;
  department_id: number; program_id: number; department: string; program: string;
  source_information: string | null; approval_evidence: string | null; evidence_file_name: string | null;
  publication_authorized: boolean; access_level: 'institutional' | 'public_metadata' | 'public';
  imported_by: number | null; imported_at: string | null; verification_status: 'pending' | 'verified' | null;
  verified_by: number | null; verified_at: string | null; verification_notes: string | null;
  published_at: string | null; verification_id: string | null; metadata_revision: number;
  file_name: string | null;
  submitted_at: string | null; academic_year: string | null;
  approved_at: string | null; historical_qr_available: number | boolean;
  student_qr_eligible: number | boolean;
  repository_eligible: number | boolean; student_verification_id: string | null;
}
export interface RepositoryAdminDetail extends RepositoryAdminRecord {
  versions: { version_number: number; change_summary: string | null; created_at: string | null }[];
  reviews: { id: number; reviewer_role: string; decision: string; remarks: string | null; reviewed_at: string | null; version_number: number; reviewer_name: string | null }[];
}
export interface RepositoryAdminData {
  records: RepositoryAdminRecord[];
  departments: { id: number; name: string; code: string }[];
  programs: { id: number; name: string; code: string; department_id: number }[];
}
export interface RepositoryVerification {
  department?: string | null; program?: string | null; adviser_name?: string | null;
  title: string; research_year: number; verification_id: string; verified_at: string;
  source_type: 'historical_import'; verification_scope: string; access_level: string;
  archive_status?: 'Archived'; archived_at?: string; imported_at?: string;
}
