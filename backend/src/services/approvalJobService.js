const db = require('../db/database');
const model = require('../models/headWorkspaceModel');
const review = require('../models/headReviewModel');
let running = false, timer;

async function enqueue(headId, id, input) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    // Do not wait on a manuscript/head row held by a running approval. The
    // unique version job deduplicates requests; apply() revalidates under lock.
    const head = await model.context(headId, connection);
    const manuscript = await model.manuscript(head, id, connection);
    if (manuscript.department_head_id !== head.id) model.failure('This manuscript is assigned to another department head.', 403);
    if (manuscript.current_version !== input.currentVersion) model.failure('The manuscript version changed. Refresh before deciding.', 409);
    const [versions] = await connection.execute('SELECT id FROM manuscript_versions WHERE manuscript_id=? AND version_number=?', [id, input.currentVersion]);
    if (!versions.length) model.failure('The current manuscript version is missing.', 409);
    const versionId = versions[0].id;
    const [existing] = await connection.execute('SELECT id,status FROM manuscript_approval_jobs WHERE manuscript_version_id=?', [versionId]);
    if (existing[0] && existing[0].status !== 'failed') {
      if (existing[0].status === 'completed' && !['approved','archived'].includes(manuscript.status)) model.failure('The previous approval is no longer current. Refresh the manuscript.',409);
      await connection.commit();
      return { jobId: existing[0].id, status: existing[0].status, current_version: input.currentVersion };
    }
    if (!await review.canReview(head, manuscript, connection)) model.failure('Recorded adviser approval and a pending final review are required.', 409);
    const [result] = await connection.execute(`INSERT INTO manuscript_approval_jobs (manuscript_version_id,head_id,remarks)
      VALUES (?,?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id),
      head_id=IF(status='failed',VALUES(head_id),head_id),remarks=IF(status='failed',VALUES(remarks),remarks),
      error_message=IF(status='failed',NULL,error_message),status=IF(status='failed','queued',status)`,
    [versionId, headId, input.remarks || '']);
    const jobId = existing[0]?.id || result.insertId;
    await connection.commit();
    // The HTTP response is sent before processing starts; the durable row survives restart.
    if (timer) setImmediate(() => { void tick().catch(error => console.error('Approval worker failed:', error.code || error.message)); });
    return { jobId, status: 'queued', current_version: input.currentVersion };
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}

async function tick() {
  if (running) return;
  running = true;
  let job;
  try {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute(`SELECT j.*,v.manuscript_id,v.version_number FROM manuscript_approval_jobs j
        JOIN manuscript_versions v ON v.id=j.manuscript_version_id
        WHERE j.status='queued' OR (j.status='processing' AND j.updated_at < DATE_SUB(NOW(),INTERVAL 10 MINUTE))
        ORDER BY j.created_at LIMIT 1 FOR UPDATE SKIP LOCKED`);
      job = rows[0];
      if (job) await connection.execute("UPDATE manuscript_approval_jobs SET status='processing',updated_at=NOW() WHERE id=?", [job.id]);
      await connection.commit();
    } catch (error) { await connection.rollback(); throw error; }
    finally { connection.release(); }
    if (!job) return;
    await review.apply(job.head_id, job.manuscript_id, { currentVersion: job.version_number, remarks: job.remarks }, false, job.id);
  } catch (error) {
    if (!job) { console.error('Approval queue failed:', error.code || error.message); return; }
    const message = error.statusCode && error.statusCode < 500 ? error.message : 'The approved PDF could not be prepared. Please try approval again.';
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const [result] = await connection.execute("UPDATE manuscript_approval_jobs SET status='failed',error_message=? WHERE id=? AND status<>'completed'", [message.slice(0, 1000), job.id]);
      if (result.affectedRows) await connection.execute(`INSERT INTO notifications (user_id,manuscript_id,title,message,type)
        VALUES (?,?,'Manuscript approval needs attention',?,'review')`, [job.head_id, job.manuscript_id, message]);
      await connection.commit();
    } catch (writeError) {
      await connection.rollback();
      console.error('Approval failure recording failed:', writeError.code || writeError.message);
    } finally { connection.release(); }
  } finally { running = false; }
}
function start() {
  if (timer) return;
  void tick().catch(error => console.error('Approval worker failed:', error.code || error.message));
  timer = setInterval(() => { void tick().catch(error => console.error('Approval worker failed:', error.code || error.message)); }, 2000);
  timer.unref();
}
module.exports = { enqueue, tick, start };
