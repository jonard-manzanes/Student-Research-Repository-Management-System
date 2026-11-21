const db = require('../db/database');
const heads = require('../models/headWorkspaceModel');
const emailService = require('./emailService');
const { renderEmail } = require('./emailTemplate');
const authConfig = require('../config/auth');
function fail(message, statusCode) { throw Object.assign(new Error(message), { statusCode }); }

async function list(headId) {
  const head = await heads.context(headId);
  const [rows] = await db.execute("SELECT u.id,CONCAT(u.first_name,' ',u.last_name) AS name,u.email,u.department_id,d.name AS department_name,u.created_at FROM users u INNER JOIN departments d ON d.id=u.department_id WHERE u.role='adviser' AND u.department_id=? AND u.account_status='pending' AND u.email_verified_at IS NOT NULL AND u.is_active=1 ORDER BY u.created_at,u.id", [head.department_id]);
  return rows;
}

// Called within the email verification transaction. Push polling delivers these same notices.
async function notifyHeads(userId, connection) {
  const [users] = await connection.execute("SELECT id,first_name,last_name,department_id FROM users WHERE id=? AND role='adviser' AND account_status='pending' AND is_active=1", [userId]);
  const user = users[0];
  if (!user) return false;
  await connection.execute("INSERT INTO notifications(user_id,title,message,type) SELECT id,?,?, 'adviser_account_request' FROM users WHERE role='department_head' AND department_id=? AND is_active=1 AND account_status='approved'", ['Adviser account approval requested', user.first_name + ' ' + user.last_name + (authConfig.sendRegistrationVerification ? ' has verified their email and is awaiting your approval.' : ' has requested an adviser account and is awaiting your approval.'), user.department_id]);
  return true;
}

async function act(headId, id, action, reason) {
  if (!['approve','reject','remove'].includes(action)) fail('Invalid account action.', 400);
  if (reason !== undefined && (typeof reason !== 'string' || reason.length > 1000)) fail('Rejection reason must be a string of at most 1000 characters.', 400);
  const connection = await db.getConnection();
  let adviser;
  try {
    await connection.beginTransaction();
    const head = await heads.context(headId, connection, true);
    const [rows] = await connection.execute("SELECT id,email,first_name,account_status,email_verified_at,is_active FROM users WHERE id=? AND role='adviser' AND department_id=? FOR UPDATE", [id, head.department_id]);
    adviser = rows[0];
    if (!adviser) fail('Adviser not found.', 404);
    if (action === 'remove') {
      if (!Number(adviser.is_active)) fail('This adviser is already inactive.', 409);
      const [assigned] = await connection.execute('SELECT id FROM student_adviser_assignments WHERE adviser_id=? AND ended_at IS NULL LIMIT 1 FOR UPDATE', [id]);
      const [active] = await connection.execute("SELECT id FROM manuscripts WHERE adviser_id=? AND status NOT IN ('approved','archived','rejected','repository_verified') LIMIT 1 FOR UPDATE", [id]);
      if (assigned.length || active.length) fail('Reassign the students assigned to this adviser and complete or reassign active manuscript reviews before removing them.', 409);
      await connection.execute('UPDATE users SET is_active=0 WHERE id=?', [id]);
    } else {
      if (adviser.account_status !== 'pending' || !adviser.email_verified_at || !Number(adviser.is_active)) fail('Only active, email-verified pending adviser requests can be decided.', 409);
      await connection.execute('UPDATE users SET account_status=?,approved_by=?,approved_at=?,rejection_reason=? WHERE id=? AND account_status=?', [action === 'approve' ? 'approved' : 'rejected', action === 'approve' ? headId : null, action === 'approve' ? new Date() : null, action === 'reject' ? reason?.trim() || null : null, id, 'pending']);
    }
    await connection.execute('INSERT INTO activity_logs(user_id,action,description) VALUES(?,?,?)', [headId, 'adviser_account_' + action, 'Adviser account ' + id + '; department ' + head.department_id + (action === 'reject' && reason?.trim() ? '; reason: ' + reason.trim() : '')]);
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
  let emailDelivered = true;
  if (action !== 'remove') {
    const message = action === 'approve' ? 'Your adviser account has been approved. You can now sign in.' : 'Your adviser account request was rejected.' + (reason?.trim() ? ' Reason: ' + reason.trim() : '');
    try { await emailService.sendOrLog({
      to: adviser.email,
      subject: 'EVSU adviser account ' + (action === 'approve' ? 'approved' : 'rejected'),
      text: message,
      html: renderEmail({ name: adviser.first_name, intro: message }),
    }, 'Adviser account ' + id + ': ' + message); }
    catch (error) { emailDelivered = false; console.error('Adviser decision email failed:', error.code || error.message); }
  }
  return { id, emailDelivered };
}
module.exports = { list, act, notifyHeads };
