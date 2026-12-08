const db = require('../db/database');
const normalizeEmail = value => String(value || '').trim().toLowerCase();
const normalizeName = value => String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const today = () => new Date().toISOString().slice(0, 10);
const messages = {
  pending: 'Your enrollment has not yet been verified. Please contact your department head.',
  expired: 'Your enrollment eligibility has expired. Please contact your department head to renew your access.',
  upcoming: 'Your enrollment access is not yet available. Please contact your department head for more information.',
  revoked: 'Your enrollment access has been restricted. Please contact your department head for assistance.',
};
function evaluate(user, records, restricted = false, date = today()) {
  if (restricted) return { status: 'revoked', restricted:true };
  const matching = records.filter(r => Number(r.department_id) === Number(user.department_id)
    && normalizeName(r.first_name) === normalizeName(user.first_name) && normalizeName(r.last_name) === normalizeName(user.last_name)
    && (!normalizeName(user.middle_initial) || !normalizeName(r.middle_name) || normalizeName(user.middle_initial)[0] === normalizeName(r.middle_name)[0]));
  const review = records.length > 0 && !matching.length;
  if (!user.email_verified_at || !matching.length) return { status: 'pending', review };
  const active = matching.filter(r => !Number(r.revoked));
  const valid = active.filter(r => r.start_date <= date && r.expiration_date >= date).sort((a,b) => b.expiration_date.localeCompare(a.expiration_date));
  if (valid.length) return { status: 'verified', validUntil: valid[0].expiration_date, recordId: valid[0].id };
  if (active.some(r => r.start_date > date)) return { status: 'upcoming' };
  if (active.some(r => r.expiration_date < date)) return { status: 'expired' };
  return { status: 'revoked' };
}
async function eligibility(user, connection = db) {
  const [records] = await connection.execute(`SELECT r.id,r.first_name,r.middle_name,r.last_name,r.revoked,b.department_id,
    DATE_FORMAT(COALESCE(r.start_date,b.start_date),'%Y-%m-%d') start_date,
    DATE_FORMAT(COALESCE(r.expiration_date,b.expiration_date),'%Y-%m-%d') expiration_date
    FROM enrollment_records r JOIN enrollment_batches b ON b.id=r.batch_id WHERE r.email=?`, [normalizeEmail(user.email)]);
  const [state] = await connection.execute('SELECT restricted FROM enrollment_student_state WHERE user_id=?', [user.id]);
  return evaluate(user, records, Boolean(Number(state[0]?.restricted)));
}
async function restriction(user) {
  if (user.role !== 'student') return null;
  const [departments] = await db.execute('SELECT enrollment_enforced FROM departments WHERE id=?', [user.department_id || 0]);
  // Unassigned students are restricted once any department has enabled enforcement.
  let enforced = Number(departments[0]?.enrollment_enforced);
  if (!user.department_id) {
    const [rows] = await db.execute('SELECT id FROM departments WHERE enrollment_enforced=1 LIMIT 1');
    enforced = rows.length;
  }
  if (!enforced) return null;
  const result = await eligibility(user);
  return result.status === 'verified' ? null : { success: false, code: 'ENROLLMENT_' + result.status.toUpperCase(), message: messages[result.status] };
}
module.exports = { normalizeEmail, normalizeName, today, evaluate, eligibility, restriction, messages };
