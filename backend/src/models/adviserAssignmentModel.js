const { fail } = require('../validators/adviserAssignmentValidation');

async function user(id, role, connection, lock = false) {
  const [rows] = await connection.execute(`SELECT u.id,u.first_name,u.last_name,u.role,u.is_active,u.account_status,u.department_id,u.program_id,
    d.name AS department_name,p.name AS program_name FROM users u
    LEFT JOIN departments d ON d.id=u.department_id LEFT JOIN programs p ON p.id=u.program_id
    WHERE u.id=? ${lock ? 'FOR UPDATE' : ''}`, [id]);
  const result = rows[0];
  if (!result || result.role !== role || !result.is_active || (result.account_status && result.account_status !== 'approved')) fail('An active ' + role.replace('_', ' ') + ' account is required.', 403);
  return result;
}
async function active(studentId, connection, lock = false) {
  const [rows] = await connection.execute(`SELECT sa.id,sa.student_id,sa.adviser_id,sa.assigned_at,
    CONCAT(a.first_name,' ',a.last_name) AS adviser_name,a.department_id,d.name AS department_name,
    a.is_active AS adviser_active,a.role AS adviser_role
    FROM student_adviser_assignments sa INNER JOIN users a ON a.id=sa.adviser_id
    LEFT JOIN departments d ON d.id=a.department_id WHERE sa.student_id=? AND sa.ended_at IS NULL ${lock ? 'FOR UPDATE' : ''}`, [studentId]);
  return rows[0] || null;
}
async function latestRequest(studentId, connection) {
  const [rows] = await connection.execute(`SELECT r.id,r.student_id,r.adviser_id,r.status,r.created_at,
    CONCAT(a.first_name,' ',a.last_name) AS adviser_name,d.name AS department_name
    FROM adviser_join_requests r INNER JOIN users a ON a.id=r.adviser_id LEFT JOIN departments d ON d.id=a.department_id
    WHERE r.student_id=? ORDER BY r.id DESC LIMIT 1`, [studentId]);
  return rows[0] || null;
}
// Shared status includes web and mobile sessions; account activation is separate.
async function online(userId, connection) {
  try { return (await require('./presenceModel').status(userId, connection)).online; }
  catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE') return false;
    throw error;
  }
}
async function activeHeads(departmentId, connection) {
  const [heads] = await connection.execute("SELECT id,CONCAT(first_name,' ',last_name) AS name FROM users WHERE role='department_head' AND department_id=? AND is_active=1 AND account_status='approved' ORDER BY last_name,first_name,id", [departmentId ?? null]);
  return Promise.all(heads.map(async head => ({ ...head, online: await online(head.id, connection) })));
}
async function studentStatus(studentId, connection) {
  const student = await user(studentId, 'student', connection);
  const assignment = await active(studentId, connection);
  const request = await latestRequest(studentId, connection);
  if (assignment) assignment.adviser_online = await online(assignment.adviser_id, connection);
  const departmentHeads = await activeHeads(student.department_id, connection);
  const usable = Boolean(assignment && assignment.adviser_active && assignment.adviser_role === 'adviser' && student.department_id && assignment.department_id === student.department_id);
  return { status: assignment ? 'assigned' : request?.status === 'pending' ? 'pending' : request?.status === 'rejected' ? 'rejected' : 'unassigned',
    assignment, request, department_heads: departmentHeads, canSubmit: usable };
}
async function pending(adviserId, connection, departmentId) {
  const [rows] = await connection.execute(`SELECT r.id,r.student_id,r.adviser_id,r.created_at,
    CONCAT(s.first_name,' ',s.last_name) AS student_name,CONCAT(a.first_name,' ',a.last_name) AS adviser_name,
    p.name AS program_name,d.name AS department_name FROM adviser_join_requests r
    INNER JOIN users s ON s.id=r.student_id INNER JOIN users a ON a.id=r.adviser_id
    LEFT JOIN programs p ON p.id=s.program_id LEFT JOIN departments d ON d.id=s.department_id
    WHERE r.status='pending' AND ${adviserId ? 'r.adviser_id=?' : 'a.department_id=? AND s.department_id=?'}
    ORDER BY r.created_at,r.id`, adviserId ? [adviserId] : [departmentId, departmentId]);
  return rows;
}
async function assignedStudents(adviserId, connection) {
  const [rows] = await connection.execute(`SELECT s.id,CONCAT(s.first_name,' ',s.last_name) AS name,
    p.name AS program_name,d.name AS department_name,s.profile_photo_key IS NOT NULL AS has_photo FROM student_adviser_assignments sa
    INNER JOIN users s ON s.id=sa.student_id LEFT JOIN programs p ON p.id=s.program_id
    LEFT JOIN departments d ON d.id=s.department_id
    WHERE sa.adviser_id=? AND sa.ended_at IS NULL AND s.is_active=1 AND s.role='student' ORDER BY s.last_name,s.first_name`, [adviserId]);
  return rows;
}
async function activeManuscripts(studentId, connection, lock = false) {
  const [rows] = await connection.execute(`SELECT m.id,m.title,m.adviser_id,m.status FROM manuscripts m
    WHERE (m.student_id=? OR EXISTS(SELECT 1 FROM manuscript_members mm WHERE mm.manuscript_id=m.id AND mm.student_id=?))
    AND m.status IN ('submitted','under_adviser_review','revision_required','adviser_approved','under_department_head_review','department_head_revision_required')
    ORDER BY m.id ${lock ? 'FOR UPDATE' : ''}`, [studentId, studentId]);
  return rows;
}
async function notify(connection, userId, title, message) {
  await connection.execute("INSERT INTO notifications(user_id,manuscript_id,title,message,type) VALUES (?,NULL,?,?, 'adviser_assignment')", [userId, title, message]);
}
async function notifyAssigned(connection, studentId, assignmentId, title, message) {
  await connection.execute(`INSERT INTO notifications(user_id,manuscript_id,title,message,type,adviser_assignment_id)
    VALUES (?,NULL,?,?,'adviser_assignment',?) ON DUPLICATE KEY UPDATE id=id`, [studentId, title, message, assignmentId]);
}
async function log(connection, actorId, action, description) {
  await connection.execute('INSERT INTO activity_logs(user_id,manuscript_id,action,description) VALUES (?,NULL,?,?)', [actorId, action, description]);
}
module.exports = { user, active, latestRequest, online, activeHeads, studentStatus, pending, assignedStudents, activeManuscripts, notify, notifyAssigned, log };
