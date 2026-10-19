import type { RepositoryAdminRecord } from '../types/historicalImport';
export const qrCandidate = (record: RepositoryAdminRecord) => ['approved', 'archived', 'repository_verified'].includes(record.status);
export function adminQrStatus(record: RepositoryAdminRecord) {
  if (record.source_type === 'historical_import' && ['archived', 'repository_verified'].includes(record.status)) {
    return record.verification_id && record.historical_qr_available ? 'Valid' : 'Not issued';
  }
  if (!record.repository_eligible) return 'Not eligible';
  if (record.source_type === 'student_submission' && !record.student_qr_eligible) return 'Not eligible';
  const issued = record.source_type === 'historical_import'
    ? record.verification_id && record.historical_qr_available
    : record.student_verification_id;
  return issued ? 'Valid' : 'Not issued';
}
export const adminQrIdentifier = (record: RepositoryAdminRecord) => record.source_type === 'historical_import' ? record.verification_id : record.student_verification_id;
export const adminQrDate = (record: RepositoryAdminRecord) => record.source_type === 'historical_import' ? record.imported_at || record.verified_at : record.approved_at;
