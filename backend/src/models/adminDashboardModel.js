const { readSnapshot } = require('./studentManuscriptModel');

async function dashboard(adminId, snapshot = readSnapshot) {
  return snapshot(async connection => {
    const [accounts] = await connection.execute("SELECT id FROM users WHERE id=? AND role IN ('admin','administrator','library_staff') AND is_active=1", [adminId]);
    if (!accounts.length) {
      const error = new Error('An active administrator account is required.');
      error.statusCode = 403;
      throw error;
    }
    const [[users]] = await connection.execute('SELECT COUNT(*) AS totalUsers, COALESCE(SUM(is_active=1),0) AS activeUsers FROM users');
    const [[manuscripts]] = await connection.execute(`SELECT COUNT(*) AS totalManuscripts,
      COALESCE(SUM(status IN ('approved','archived','repository_verified')),0) AS approved,
      COALESCE(SUM(status IN ('submitted','under_adviser_review','revision_required','adviser_approved',
        'under_department_head_review','department_head_revision_required','pending_verification')),0) AS inWorkflow
      FROM manuscripts`);
    const [byDepartment] = await connection.execute(`SELECT COALESCE(d.name,'Department not recorded') AS label, COUNT(*) AS count
      FROM manuscripts m LEFT JOIN users s ON s.id=m.student_id
      LEFT JOIN historical_imports h ON h.manuscript_id=m.id
      LEFT JOIN departments d ON d.id=COALESCE(h.department_id,s.department_id)
      GROUP BY d.id,d.name ORDER BY label`);
    const researchYear = `COALESCE(CAST(h.research_year AS CHAR),CAST(YEAR(COALESCE(m.approved_at,m.archived_at,m.submitted_at)) AS CHAR),'Research year not recorded')`;
    const [byYear] = await connection.execute(`SELECT ${researchYear} AS label,COUNT(*) AS count
      FROM manuscripts m LEFT JOIN historical_imports h ON h.manuscript_id=m.id
      WHERE m.status<>'draft' GROUP BY ${researchYear} ORDER BY label`);
    const [logs] = await connection.execute(`SELECT l.id,l.action,l.description AS targetLabel,l.created_at AS timestamp,
      COALESCE(CONCAT(u.first_name,' ',u.last_name),'System') AS userName,
      CASE WHEN u.role='admin' THEN 'administrator' ELSE COALESCE(u.role,'system') END AS role
      FROM activity_logs l LEFT JOIN users u ON u.id=l.user_id ORDER BY l.created_at DESC,l.id DESC LIMIT 7`);
    const [[issues]] = await connection.execute(`SELECT COUNT(*) AS pendingIssues FROM manuscripts m
      WHERE m.source_type='student_submission' AND m.status IN ('approved','archived','repository_verified')
      AND NOT EXISTS (SELECT 1 FROM manuscript_versions v JOIN manuscript_verifications q ON q.manuscript_version_id=v.id
        WHERE v.manuscript_id=m.id AND v.version_number=m.current_version AND LENGTH(q.qr_svg)>0)`);
    const stats = Object.fromEntries(Object.entries({ ...users, ...manuscripts, ...issues }).map(([key, value]) => [key, Number(value)]));
    return { stats, byDepartment, byYear, logs };
  });
}
module.exports = { dashboard };
