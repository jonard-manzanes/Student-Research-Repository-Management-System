export interface StudentVerification {
  department?: string | null; program?: string | null; adviser_name?: string | null; research_year?: number | null;
  source_type: 'student_submission';
  title: string;
  authors: string[];
  verification_id: string;
  approval_status: 'approved';
  approved_at: string;
  version_number: number;
  verification_scope: string;
}

export type PublicVerification = StudentVerification | import('./historicalImport').RepositoryVerification;

export interface StudentVerificationQr {
  verification_id: string;
  verification_url: string;
  qr_svg: string;
  version_number: number;
}
