const db = require('../db/database');
const { eligibility, today, messages } = require('./enrollmentEligibilityService');
async function reconcile(departmentId, { deliver = true } = {}) {
  const [users] = await db.execute("SELECT id,email,role,first_name,middle_initial,last_name,email_verified_at,department_id FROM users WHERE role='student' AND email_verified_at IS NOT NULL" + (departmentId ? ' AND department_id=?' : ''), departmentId ? [departmentId] : []);
  for (const user of users) {
    const result = await eligibility(user);
    const days = result.validUntil ? (Date.parse(result.validUntil) - Date.parse(today())) / 86400000 : Infinity;
    const key = result.status + ':' + (result.validUntil || '') + (days <= 7 ? ':approaching' : '');
    const c = await db.getConnection();
    try {
      await c.beginTransaction();
      await c.execute('INSERT IGNORE INTO enrollment_student_state(user_id) VALUES(?)', [user.id]);
      const [[previous]] = await c.execute('SELECT notification_key,notified_status FROM enrollment_student_state WHERE user_id=? FOR UPDATE', [user.id]);
      if (previous.notification_key === key) { await c.commit(); continue; }
      await c.execute('UPDATE enrollment_student_state SET notification_key=?,notified_status=? WHERE user_id=?', [key,result.status,user.id]);
      if (result.status === 'pending' || result.status === 'upcoming') { await c.commit(); continue; }
      const title = result.status === 'verified' ? (days <= 7 ? 'Enrollment approaching expiration' : previous.notified_status && !['pending','upcoming'].includes(previous.notified_status) ? 'Enrollment restored or renewed' : 'Enrollment verified') : 'Enrollment ' + result.status;
      const message = result.status === 'verified' ? 'Your enrollment is valid through ' + result.validUntil + ' (UTC). Account activation and email verification requirements still apply.' : messages[result.status];
      await c.execute("INSERT INTO notifications(user_id,title,message,type) VALUES(?,?,?,'enrollment')", [user.id,title,message]);
      await c.commit();
    } catch (error) { await c.rollback(); console.error('Enrollment notification failed:', error.code || error.message); }
    finally { c.release(); }
  }
  if (deliver) await deliverPending(departmentId);
}
async function deliverPending(departmentId) {
  const [rows] = await db.execute(`SELECT n.id,n.user_id,n.title,n.message,u.email FROM notifications n
    JOIN users u ON u.id=n.user_id WHERE n.type='enrollment' AND n.enrollment_emailed_at IS NULL
    AND (n.enrollment_email_claim_until IS NULL OR n.enrollment_email_claim_until<=UTC_TIMESTAMP())
    ${departmentId ? 'AND u.department_id=?' : ''} ORDER BY n.id LIMIT 100`,departmentId ? [departmentId] : []);
  for (const row of rows) {
    const [claim] = await db.execute(`UPDATE notifications SET enrollment_email_claim_until=UTC_TIMESTAMP()+INTERVAL 5 MINUTE
      WHERE id=? AND enrollment_emailed_at IS NULL AND (enrollment_email_claim_until IS NULL OR enrollment_email_claim_until<=UTC_TIMESTAMP())`,[row.id]);
    if (!claim.affectedRows) continue;
    try {
      await require('./emailService').sendOrLog({to:row.email,subject:row.title,text:row.message},'Enrollment notice for user ' + row.user_id);
      await db.execute('UPDATE notifications SET enrollment_emailed_at=UTC_TIMESTAMP(),enrollment_email_claim_until=NULL WHERE id=?',[row.id]);
    } catch (error) {
      await db.execute('UPDATE notifications SET enrollment_email_claim_until=NULL WHERE id=?',[row.id]);
      console.error('Enrollment email delivery failed:',error.code || error.message);
    }
  }
}
let running = false;
let delivering = false;
async function deliverQueue() {
  if (delivering) return;
  delivering = true;
  try { await deliverPending(); } catch(error) { console.error('Enrollment delivery queue failed:',error.code || error.message); }
  finally { delivering = false; }
}
async function tick() {
  if (running) return;
  running = true;
  try { await reconcile(undefined,{deliver:false}); await deliverQueue(); } catch (error) { console.error('Enrollment reconciliation failed:', error.code || error.message); }
  finally { running = false; }
}
function start() {
  void tick();
  const timer = setInterval(tick, 60 * 60 * 1000); timer.unref();
  const deliveryTimer = setInterval(deliverQueue,60 * 1000); deliveryTimer.unref();
}
module.exports = { reconcile, deliverPending, start };
