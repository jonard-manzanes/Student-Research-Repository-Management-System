import type { PublicVerification } from '../../types/verification';

export function VerificationResult({ record }: { record: PublicVerification }) {
  return <>
    <h2>{record.source_type === 'student_submission' ? 'Verified Approved Manuscript' : 'Verified Repository Record'}</h2>
    <p>{record.title}</p>
    {record.source_type === 'student_submission' ? <>
      <p>Authors: {record.authors.join(', ')}</p>
      <p>Approval status: Approved by Department Head</p>
      <p>Approval date: {new Date(record.approved_at).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Manila' })}</p>
      <p>Approved version: {record.version_number}</p>
    </> : <p>Research year: {record.research_year}</p>}
    <p className="public-mono">{record.verification_id}</p>
    <p>{record.verification_scope}</p>
  </>;
}
