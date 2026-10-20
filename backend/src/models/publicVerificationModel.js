const eligible = require('./repositoryEligibility');

async function studentVerification(code, connection) {
  const [rows] = await connection.execute(`SELECT m.id AS manuscript_id, m.student_id, m.title,
    q.verification_id, v.version_number, d.name AS department, p.name AS program,
    CONCAT(adviser.first_name, ' ', adviser.last_name) AS adviser_name,
    YEAR(m.approved_at) AS research_year,
    (SELECT MIN(r.reviewed_at) FROM reviews r WHERE r.manuscript_version_id = v.id
      AND r.reviewer_role = 'department_head' AND r.reviewer_id = m.department_head_id
      AND r.decision = 'approved') AS approved_at
    FROM manuscript_verifications q JOIN manuscript_versions v ON v.id = q.manuscript_version_id
    JOIN manuscripts m ON m.id = v.manuscript_id
    LEFT JOIN users student ON student.id = m.student_id
    LEFT JOIN departments d ON d.id = student.department_id
    LEFT JOIN programs p ON p.id = student.program_id
    LEFT JOIN users adviser ON adviser.id = m.adviser_id
    WHERE q.verification_id = ? AND m.source_type = 'student_submission'
      AND v.version_number = m.current_version AND v.status = 'approved'
      AND m.approved_at IS NOT NULL AND ${eligible}`, [code]);
  const record = rows[0];
  if (!record?.approved_at) return null;
  const [authors] = await connection.execute(`SELECT u.first_name, u.last_name FROM users u
    WHERE u.id = ? OR EXISTS (SELECT 1 FROM manuscript_members mm WHERE mm.manuscript_id = ? AND mm.student_id = u.id)
    ORDER BY (u.id = ?) DESC, u.id`, [record.student_id, record.manuscript_id, record.student_id]);
  return {
    title: record.title,
    department: record.department, program: record.program,
    adviser_name: record.adviser_name, research_year: record.research_year,
    authors: authors.map(author => `${author.first_name} ${author.last_name}`.trim()),
    verification_id: record.verification_id,
    source_type: 'student_submission',
    approval_status: 'approved',
    approved_at: record.approved_at,
    version_number: record.version_number,
    verification_scope: 'Department Head approval of the identified manuscript version.',
  };
}

module.exports = { studentVerification };
