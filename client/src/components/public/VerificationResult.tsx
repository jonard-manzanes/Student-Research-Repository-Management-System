import type { PublicVerification } from '../../types/verification';
import { capitalizeName } from '../../utils/publicResearch';

export function VerificationResult({ record }: { record: PublicVerification }) {
  return <>
    <h2>{record.source_type === 'student_submission' ? 'Verified Approved Manuscript' : 'Archived Historical Record'}</h2>
    <p>{record.title}</p>
    {record.source_type === 'student_submission' ? <>
      <p>Authors: {record.authors.map(capitalizeName).join(', ')}</p>
      <p>Approval status: Approved by Department Head</p>
      <p>Approval date: {new Date(record.approved_at).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Manila' })}</p>
      <p>Approved version: {record.version_number}</p>
    </> : <p>Research year: {record.research_year}</p>}
    <p className="public-mono">{record.verification_id}</p>
    <p>{record.verification_scope}</p>
    <dl className="public-verification-metadata">
      {record.department?.trim() && <div><dt>Department</dt><dd>{record.department}</dd></div>}
      {record.program?.trim() && <div><dt>Program</dt><dd>{record.program}</dd></div>}
      {record.adviser_name?.trim() && <div><dt>Adviser</dt><dd>{record.adviser_name}</dd></div>}
      {record.source_type === 'student_submission' && !!record.research_year && <div><dt>Research year</dt><dd>{record.research_year}</dd></div>}
    </dl>
  </>;
}
