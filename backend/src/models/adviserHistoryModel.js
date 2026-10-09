const JOINS = `FROM reviews r
  LEFT JOIN manuscript_versions v ON v.id = r.manuscript_version_id
  LEFT JOIN manuscripts m ON m.id = v.manuscript_id
  LEFT JOIN users student ON student.id = m.student_id`;
const OWN_REVIEW = "r.reviewer_id = ? AND r.reviewer_role = 'adviser' AND r.decision IN ('approved', 'revision_required')";
const FIELDS = `r.id, r.manuscript_version_id AS reviewed_version_id, v.manuscript_id, m.title, CONCAT(student.first_name, ' ', student.last_name) AS student_name,
  v.version_number, COALESCE(r.reviewed_at, r.created_at) AS review_date, r.decision, r.remarks,
  v.file_name, v.created_at AS version_created_at,
  COALESCE((m.adviser_id = r.reviewer_id AND m.status = 'under_adviser_review' AND v.version_number = m.current_version AND v.file_url IS NOT NULL), 0) AS can_access_pdf`;

async function list(adviserId, options, connection) {
  const params = [adviserId];
  let where = OWN_REVIEW;
  if (options.decision !== 'all') { where += ' AND r.decision = ?'; params.push(options.decision); }
  if (options.search) {
    const search = '%' + options.search.replace(/[!%_]/g, character => '!' + character) + '%';
    where += ` AND (m.title LIKE ? ESCAPE '!' OR CONCAT(student.first_name, ' ', student.last_name) LIKE ? ESCAPE '!'
      OR EXISTS (SELECT 1 FROM manuscript_members mm INNER JOIN users author ON author.id = mm.student_id
                 WHERE mm.manuscript_id = m.id AND CONCAT(author.first_name, ' ', author.last_name) LIKE ? ESCAPE '!'))`;
    params.push(search, search, search);
  }
  const [counts] = await connection.execute('SELECT COUNT(*) AS total ' + JOINS + ' WHERE ' + where, params);
  const total = Number(counts[0].total);
  const totalPages = Math.ceil(total / options.pageSize);
  const page = Math.min(options.page, Math.max(1, totalPages));
  const order = options.sort === 'oldest' ? 'ASC' : 'DESC';
  const [items] = await connection.execute('SELECT ' + FIELDS + ' ' + JOINS + ' WHERE ' + where +
    ' ORDER BY COALESCE(r.reviewed_at, r.created_at) ' + order + ', r.id ' + order +
    ' LIMIT ' + options.pageSize + ' OFFSET ' + ((page - 1) * options.pageSize), params);
  return { items, pagination: { page, pageSize: options.pageSize, total, totalPages } };
}

async function detail(adviserId, reviewId, connection) {
  const [rows] = await connection.execute('SELECT ' + FIELDS + ' ' + JOINS + ' WHERE ' + OWN_REVIEW + ' AND r.id = ?', [adviserId, reviewId]);
  if (!rows.length) return null;
  const [revisions] = await connection.execute(`SELECT rr.id, DATE_FORMAT(rr.due_date, '%Y-%m-%d') AS due_date, rr.status
    FROM revision_requests rr INNER JOIN reviews r ON r.manuscript_version_id = rr.manuscript_version_id
    WHERE r.id = ? AND r.reviewer_id = ? AND rr.requested_by = r.reviewer_id AND rr.reviewer_role = 'adviser'
      AND r.decision = 'revision_required' AND CAST(rr.remarks AS BINARY) = CAST(r.remarks AS BINARY)
      AND rr.created_at = COALESCE(r.reviewed_at, r.created_at) ORDER BY rr.id`, [reviewId, adviserId]);
  return { ...rows[0], revisions };
}

async function pdf(adviserId, reviewId, connection) {
  const [rows] = await connection.execute('SELECT v.file_name, v.file_url ' + JOINS + ' WHERE ' + OWN_REVIEW +
    " AND r.id = ? AND m.adviser_id = ? AND m.status = 'under_adviser_review' AND v.version_number = m.current_version AND v.file_url IS NOT NULL", [adviserId, reviewId, adviserId]);
  return rows[0] || null;
}

module.exports = { list, detail, pdf };
