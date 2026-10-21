async function list(adviserId, connection) {
  const [rows] = await connection.execute(
    `SELECT student.id AS student_id, student.first_name, student.last_name,
            program.name AS program_name, department.name AS department_name,
            m.id AS manuscript_id, m.title, m.status, version.version_number AS latest_version,
            m.submitted_at,
            (SELECT MAX(r.reviewed_at) FROM reviews r
             INNER JOIN manuscript_versions rv ON rv.id = r.manuscript_version_id
             WHERE rv.manuscript_id = m.id AND r.reviewer_role = 'adviser' AND r.decision = 'approved') AS adviser_approved_at,
            CASE WHEN m.student_id = student.id THEN 'lead' ELSE 'member' END AS author_role
     FROM manuscripts m
     INNER JOIN users student ON (student.id = m.student_id OR EXISTS (
       SELECT 1 FROM manuscript_members mm WHERE mm.manuscript_id = m.id AND mm.student_id = student.id))
     LEFT JOIN programs program ON program.id = student.program_id
     LEFT JOIN departments department ON department.id = student.department_id
     LEFT JOIN manuscript_versions version ON version.manuscript_id = m.id AND version.version_number = m.current_version
     WHERE m.adviser_id = ? AND student.role = 'student' AND student.is_active = 1
     ORDER BY student.last_name, student.first_name, student.id, m.updated_at DESC, m.id DESC`,
    [adviserId],
  );
  return rows;
}

module.exports = { list };
