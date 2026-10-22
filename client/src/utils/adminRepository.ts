import type { RepositoryAdminRecord } from '../types/historicalImport';
export const repositoryStatusLabel = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
export const repositoryDisplayStatus = (record: RepositoryAdminRecord) =>
  record.repository_eligible || ['approved', 'archived', 'repository_verified'].includes(record.status)
    ? 'archived' : record.status;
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
