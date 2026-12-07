import type { RepositoryAdminRecord } from '../types/historicalImport';
const labels: Record<string, string> = {
 submitted: 'Adviser Review', under_adviser_review: 'Adviser Review', adviser_approved: 'Department Head Review', under_department_head_review: 'Department Head Review', revision_required: 'Revision Required', department_head_revision_required: 'Revision Required', pending_verification: 'Pending Verification', approved: 'Approved', published: 'Published', archived: 'Archived', repository_verified: 'Archived', rejected: 'Rejected', draft: 'Draft',
};
export const repositoryStatusLabel = (value: string) => labels[value] || value.replaceAll('_', ' ');
export const repositoryDisplayStatus = (record: RepositoryAdminRecord) => {
 if (['archived', 'repository_verified'].includes(record.status)) return 'archived';
 if (record.repository_eligible) return 'published';
 if (record.status === 'submitted') return 'under_adviser_review';
 if (record.status === 'adviser_approved') return 'under_department_head_review';
 if (record.status === 'department_head_revision_required') return 'revision_required';
 return record.status;
};
export const repositoryStatusTone = (status: string) => ['approved','published','archived'].includes(status) ? 'approved' : ['revision_required','rejected'].includes(status) ? 'needs-attention' : ['under_adviser_review','under_department_head_review','pending_verification'].includes(status) ? 'in-review' : 'draft';
export const repositoryAddedDate = (record: RepositoryAdminRecord) =>
  record.source_type === 'historical_import' || repositoryDisplayStatus(record) === 'archived'
    ? record.imported_at || record.created_at
    : record.submitted_at || record.created_at;
export const repositoryYear = (record: RepositoryAdminRecord) => {
  if (record.source_type === 'historical_import') return record.research_year ? String(record.research_year) : 'Not recorded';
  // Student repository research years are derived from final approval, as in the public catalog.
  return record.approved_at?.match(/^(\d{4})-/)?.[1] || 'Not recorded';
};
export const repositoryQr = (record: RepositoryAdminRecord) => record.source_type === 'historical_import'
  ? (record.historical_qr_available && record.verification_id ? 'Valid' : 'Not generated')
  : (record.repository_eligible && record.student_verification_id ? 'Valid' : 'Not generated');
export const repositoryPublication = (record: RepositoryAdminRecord) => record.repository_eligible
  ? (record.status === 'archived' ? 'Archived' : 'Published') : 'Not yet published';
export const repositoryInWorkflow = (record: RepositoryAdminRecord) => ['submitted','under_adviser_review','revision_required','adviser_approved','under_department_head_review','department_head_revision_required','pending_verification'].includes(record.status);
