// Shared evidence requirement for institution-only repository access.
module.exports = "m.status IN ('approved','archived') " +
  "AND EXISTS (SELECT 1 FROM reviews r INNER JOIN manuscript_versions v ON v.id=r.manuscript_version_id " +
  "WHERE v.manuscript_id=m.id AND v.version_number=m.current_version AND r.reviewer_role='department_head' AND r.reviewer_id=m.department_head_id AND r.decision='approved') " +
  "AND EXISTS (SELECT 1 FROM reviews r INNER JOIN manuscript_versions v ON v.id=r.manuscript_version_id " +
  "WHERE v.manuscript_id=m.id AND v.version_number<=m.current_version AND r.reviewer_role='adviser' AND r.reviewer_id=m.adviser_id AND r.decision='approved')";
