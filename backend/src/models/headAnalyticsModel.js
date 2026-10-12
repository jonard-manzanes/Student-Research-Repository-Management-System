const workspace = require('./headWorkspaceModel');

// One row per decision. Unknown or inconsistent actionable timestamps remain null.
const REVIEW_FROM = `FROM reviews r INNER JOIN manuscript_versions v ON v.id=r.manuscript_version_id
 INNER JOIN manuscripts m ON m.id=v.manuscript_id INNER JOIN users student ON student.id=m.student_id`;
const START = `CASE WHEN r.reviewer_role='adviser' THEN
 CASE WHEN v.version_number=1 THEN m.submitted_at ELSE v.created_at END
 ELSE COALESCE((SELECT MAX(a.reviewed_at) FROM reviews a
 INNER JOIN manuscript_versions av ON av.id=a.manuscript_version_id
 WHERE av.manuscript_id=m.id AND av.version_number=v.version_number
 AND a.reviewer_role='adviser' AND a.decision='approved' AND a.reviewed_at<=r.reviewed_at),
 CASE WHEN EXISTS (SELECT 1 FROM revision_requests rr INNER JOIN manuscript_versions rv ON rv.id=rr.manuscript_version_id
 WHERE rr.manuscript_id=m.id AND rr.reviewer_role='department_head' AND rv.version_number=v.version_number-1)
 THEN v.created_at END) END`;
const HOURS = `CASE WHEN r.reviewed_at>=(${START}) THEN TIMESTAMPDIFF(SECOND,(${START}),r.reviewed_at)/3600.0 END`;
async function analytics(head, options, connection) {
  const scope = workspace.where(head.department_id, options);
  const [metrics] = await connection.execute(`SELECT COUNT(*) AS total,
   SUM(EXISTS(SELECT 1 FROM reviews r INNER JOIN manuscript_versions v ON v.id=r.manuscript_version_id
    WHERE v.manuscript_id=m.id AND r.reviewer_role='department_head' AND r.decision='approved')) AS approved,
   SUM(EXISTS(SELECT 1 FROM reviews r INNER JOIN manuscript_versions v ON v.id=r.manuscript_version_id
    WHERE v.manuscript_id=m.id AND r.decision='revision_required') OR EXISTS
    (SELECT 1 FROM revision_requests rr WHERE rr.manuscript_id=m.id)) AS revised
   FROM manuscripts m INNER JOIN users student ON student.id=m.student_id WHERE ${scope.sql}`, scope.values);
  const [timing] = await connection.execute(`SELECT AVG(${HOURS}) AS averageReviewHours, COUNT(${HOURS}) AS timedReviews
   ${REVIEW_FROM} WHERE ${scope.sql} AND r.decision<>'pending'`, scope.values);
  const [advisers] = await connection.execute(`SELECT id,CONCAT(first_name,' ',last_name) AS name FROM users
   WHERE department_id=? AND role='adviser' ORDER BY last_name,first_name,id`, [head.department_id]);
  const [assignments] = await connection.execute(`SELECT m.adviser_id,COUNT(*) AS totalManuscripts,
   SUM(m.status IN ('submitted','under_adviser_review')) AS pendingReviews
   FROM manuscripts m INNER JOIN users student ON student.id=m.student_id WHERE ${scope.sql} GROUP BY m.adviser_id`, scope.values);
  const [history] = await connection.execute(`SELECT r.reviewer_id,COUNT(DISTINCT m.id) AS completedReviews,
   COUNT(DISTINCT CASE WHEN r.decision='revision_required' THEN m.id END) AS revisionRequests,
   AVG(${HOURS}) AS averageReviewHours ${REVIEW_FROM}
   WHERE ${scope.sql} AND r.reviewer_role='adviser' AND r.decision<>'pending' GROUP BY r.reviewer_id`, scope.values);
  const [domains] = await connection.execute(`SELECT COALESCE(NULLIF(TRIM(m.research_domain),''),'Not recorded') AS label,COUNT(*) AS count
   FROM manuscripts m INNER JOIN users student ON student.id=m.student_id WHERE ${scope.sql} GROUP BY label ORDER BY count DESC,label`, scope.values);
  const [programs] = await connection.execute(`SELECT p.id,p.name AS label,COUNT(scoped.id) AS count FROM programs p
   LEFT JOIN (SELECT m.id,student.program_id FROM manuscripts m INNER JOIN users student ON student.id=m.student_id WHERE ${scope.sql}) scoped
   ON scoped.program_id=p.id WHERE p.department_id=? ${options.programId ? 'AND p.id=?' : ''}
   GROUP BY p.id,p.name ORDER BY p.name,p.id`, [...scope.values,head.department_id,...(options.programId ? [options.programId] : [])]);
  const [missingProgram] = await connection.execute(`SELECT COUNT(*) AS count FROM manuscripts m INNER JOIN users student ON student.id=m.student_id
   WHERE ${scope.sql} AND NOT EXISTS(SELECT 1 FROM programs p WHERE p.id=student.program_id AND p.department_id=?)`,[...scope.values,head.department_id]);
  const [unclassified] = await connection.execute(`SELECT m.id,m.title FROM manuscripts m INNER JOIN users student ON student.id=m.student_id
   WHERE ${scope.sql} AND NULLIF(TRIM(m.research_domain),'') IS NULL ORDER BY m.id LIMIT 50`, scope.values);
  // Submission filters select the cohort; access dates additionally select events within it.
  let eventWhere = scope.sql + " AND log.action IN ('repository_view','repository_download')";
  const eventValues = [...scope.values];
  if (options.from) { eventWhere += ' AND log.created_at>=?'; eventValues.push(options.from); }
  if (options.to) { eventWhere += ' AND log.created_at<DATE_ADD(?,INTERVAL 1 DAY)'; eventValues.push(options.to); }
  const eventFrom = 'FROM activity_logs log INNER JOIN manuscripts m ON m.id=log.manuscript_id INNER JOIN users student ON student.id=m.student_id';
  const [usage] = await connection.execute(`SELECT COALESCE(SUM(log.action='repository_view'),0) AS views,
   COALESCE(SUM(log.action='repository_download'),0) AS downloads ${eventFrom} WHERE ${eventWhere}`, eventValues);
  const [monthly] = await connection.execute(`SELECT DATE_FORMAT(log.created_at,'%Y-%m') AS label,
   SUM(log.action='repository_view') AS views,SUM(log.action='repository_download') AS downloads
   ${eventFrom} WHERE ${eventWhere} AND log.created_at IS NOT NULL GROUP BY label ORDER BY label`, eventValues);
  async function top(action) {
    const [rows] = await connection.execute(`SELECT m.id,m.title AS label,COUNT(*) AS count ${eventFrom}
     WHERE ${eventWhere} AND log.action=? GROUP BY m.id,m.title ORDER BY count DESC,m.id LIMIT 5`, [...eventValues,action]);
    return rows.map(row => ({...row,count:Number(row.count)}));
  }
  const byMonth=[];
  const monthlyCounts=new Map(monthly.map(row=>[row.label,row]));
  if(monthly.length) {
    const start=new Date(monthly[0].label+'-01T00:00:00Z');
    const end=monthly[monthly.length-1].label;
    for(let month=start.toISOString().slice(0,7);month<=end;start.setUTCMonth(start.getUTCMonth()+1),month=start.toISOString().slice(0,7)) {
      const row=monthlyCounts.get(month);
      byMonth.push({label:month,views:Number(row?.views||0),downloads:Number(row?.downloads||0)});
    }
  }
  const total = Number(metrics[0].total);
  return {
    byProgram:[...programs.map(row => ({...row,count:Number(row.count)})),...(Number(missingProgram[0].count) ? [{label:'Program not recorded in department',count:Number(missingProgram[0].count)}] : [])],
    overview: {totalManuscripts:total,approvalRate:total ? Number(metrics[0].approved)/total*100 : null,
      revisionRate:total ? Number(metrics[0].revised)/total*100 : null,
      averageReviewHours:timing[0].averageReviewHours===null ? null : Number(timing[0].averageReviewHours),timedReviews:Number(timing[0].timedReviews)},
    byDomain:domains.map(row => ({...row,count:Number(row.count)})),unclassified,
    adviserWorkload:advisers.map(adviser => {
      const assigned=assignments.find(row => Number(row.adviser_id)===adviser.id);
      const reviews=history.find(row => Number(row.reviewer_id)===adviser.id);
      return {...adviser,totalManuscripts:Number(assigned?.totalManuscripts||0),pendingReviews:Number(assigned?.pendingReviews||0),
        completedReviews:Number(reviews?.completedReviews||0),revisionRequests:Number(reviews?.revisionRequests||0),
        averageReviewHours:reviews?.averageReviewHours==null ? null : Number(reviews.averageReviewHours)};
    }),
    usage:{views:Number(usage[0].views),downloads:Number(usage[0].downloads),mostViewed:await top('repository_view'),
      mostDownloaded:await top('repository_download'),byMonth},
  };
}
module.exports = {analytics};
