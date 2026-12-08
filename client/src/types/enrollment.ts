export type EnrollmentStatus = 'pending' | 'verified' | 'upcoming' | 'expired' | 'revoked';
export interface EnrollmentStudent { first_name: string; middle_name: string; last_name: string; email: string }
export interface EnrollmentRecord extends EnrollmentStudent {
  id: number | null; user_id: number | null; batch_id?: number; batch_name?: string;
  registration_status: string; email_status: string; account_status: string | null;
  status: EnrollmentStatus; eligibility_status?: EnrollmentStatus; review: boolean; revoked?: number; student_restricted?: boolean;
  start_date?: string; expiration_date?: string;
}
export interface EnrollmentBatch {
  id: number; name: string; academic_year: string; semester: string; start_date: string;
  expiration_date: string; uploaded_at: string; uploaded_by_name: string; total_students: number; status: string;
}
export interface EnrollmentData {
  enforced: boolean;
  summary: { total: number; registered: number; unregistered: number; pending: number; restricted: number };
  batches: EnrollmentBatch[]; items: EnrollmentRecord[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}
export interface EnrollmentPreview { records: EnrollmentStudent[]; errors: { row: number; message: string }[]; total: number }
