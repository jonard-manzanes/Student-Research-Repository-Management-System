const db = require('../db/database');
const model = require('../models/adviserAssignmentModel');
const codes = require('./adviserJoinCodeService');
const transaction = require('./adviserAssignmentTransaction');
const { fail, id, joinCode, reassignment } = require('../validators/adviserAssignmentValidation');

const sameDepartment = (student, adviser) => {
  if (!student.department_id || student.department_id !== adviser.department_id) fail('Student and adviser must belong to the same department.', 403);
};
async function status(studentId) {
  return transaction(async connection => {
    await model.user(studentId, 'student', connection, true);
    return model.studentStatus(studentId, connection);
  });
}
async function join(studentId, body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('A join code is required.');
  const code = joinCode(body.code);
  return transaction(async connection => {
    const student = await model.user(studentId, 'student', connection, true);
    if (await model.active(studentId, connection, true)) fail('You already have an adviser assignment. Contact your Department Head to change it.', 409);
    const request = await model.latestRequest(studentId, connection);
    const [codeRows] = await connection.execute(`SELECT adviser_id FROM adviser_join_codes WHERE code_hash=?
      AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>UTC_TIMESTAMP()) FOR UPDATE`, [codes.hash(code)]);
    if (!codeRows.length) fail('This join code is invalid, expired or revoked.');
    const adviser = await model.user(codeRows[0].adviser_id, 'adviser', connection, true);
    sameDepartment(student, adviser);
    if (request?.status === 'pending') await connection.execute("UPDATE adviser_join_requests SET status='cancelled',reviewed_at=UTC_TIMESTAMP(),reviewed_by=? WHERE id=?", [studentId, request.id]);
    const [created] = await connection.execute('INSERT INTO student_adviser_assignments(student_id,adviser_id,assigned_by) VALUES (?,?,?)', [studentId, adviser.id, studentId]);
    await model.notifyAssigned(connection, studentId, created.insertId, 'Adviser joined', 'You are now assigned to ' + adviser.first_name + ' ' + adviser.last_name + '.');
    await model.notify(connection, adviser.id, 'Student joined', student.first_name + ' ' + student.last_name + ' joined using your adviser code.');
    await model.log(connection, studentId, 'adviser_joined', `Student ${studentId} joined adviser ${adviser.id} by code.`);
    return model.studentStatus(studentId, connection);
  });
}
async function adviserOverview(adviserId) {
  const adviser = await model.user(adviserId, 'adviser', db);
  return { code: await codes.current(adviserId), pendingRequests: await model.pending(adviserId, db),
    department_name: adviser.department_name ?? null,
    department_heads: adviser.department_id ? await model.activeHeads(adviser.department_id, db) : [] };
}
async function decide(adviserId, requestId, decision) {
  requestId = id(requestId);
  if (!['approve', 'reject'].includes(decision)) fail('Choose approve or reject.');
  return transaction(async connection => {
    const adviser = await model.user(adviserId, 'adviser', connection, true);
    // Read identity before locking the student, then lock and recheck the request.
    const [identities] = await connection.execute('SELECT student_id FROM adviser_join_requests WHERE id=? AND adviser_id=?', [requestId, adviserId]);
    if (!identities.length) fail('Join request not found.', 404);
    const student = await model.user(identities[0].student_id, 'student', connection, true);
    const [rows] = await connection.execute('SELECT * FROM adviser_join_requests WHERE id=? AND adviser_id=? FOR UPDATE', [requestId, adviserId]);
    const request = rows[0];
    if (request.status !== 'pending') fail('This request has already been reviewed.', 409);
    let assignmentId;
    if (decision === 'approve') {
      sameDepartment(student, adviser);
      if (await model.active(student.id, connection, true)) fail('This student already has an active assignment.', 409);
      const [created] = await connection.execute('INSERT INTO student_adviser_assignments(student_id,adviser_id,assigned_by) VALUES (?,?,?)', [student.id, adviserId, adviserId]);
      assignmentId = created.insertId;
    }
    await connection.execute('UPDATE adviser_join_requests SET status=?,reviewed_at=UTC_TIMESTAMP(),reviewed_by=? WHERE id=?', [decision === 'approve' ? 'approved' : 'rejected', adviserId, requestId]);
    if (decision === 'approve') await model.notifyAssigned(connection, student.id, assignmentId, 'Adviser request approved',
      'You are now assigned to ' + adviser.first_name + ' ' + adviser.last_name + ' — ' + (adviser.department_name || 'Department not recorded') + '.');
    else await model.notify(connection, student.id, 'Adviser request rejected', 'Your adviser request was rejected. You may enter another adviser join code.');
    if (decision === 'approve') await model.notify(connection, adviserId, 'Student assignment completed', student.first_name + ' ' + student.last_name + ' is now assigned to you.');
    await model.log(connection, adviserId, 'adviser_join_' + (decision === 'approve' ? 'approved' : 'rejected'), `Request ${requestId}; student ${student.id}; adviser ${adviserId}.`);
    return { id: requestId, status: decision === 'approve' ? 'approved' : 'rejected' };
  });
}
async function headOverview(headId) {
  const head = await model.user(headId, 'department_head', db);
  if (!head.department_id) fail('Your department is not assigned.', 403);
  const [advisers] = await db.execute(`SELECT id,CONCAT(first_name,' ',last_name) AS name FROM users
    WHERE department_id=? AND role='adviser' AND is_active=1 AND account_status='approved' ORDER BY last_name,first_name`, [head.department_id]);
  const [students] = await db.execute(`SELECT s.id,CONCAT(s.first_name,' ',s.last_name) AS name,p.name AS program_name,
    sa.id AS assignment_id,sa.adviser_id,CONCAT(a.first_name,' ',a.last_name) AS adviser_name
    FROM users s LEFT JOIN programs p ON p.id=s.program_id
    LEFT JOIN student_adviser_assignments sa ON sa.student_id=s.id AND sa.ended_at IS NULL
    LEFT JOIN users a ON a.id=sa.adviser_id WHERE s.department_id=? AND s.role='student' AND s.is_active=1 ORDER BY s.last_name,s.first_name`, [head.department_id]);
  return { advisers, students, pendingRequests: await model.pending(null, db, head.department_id) };
}
async function headStudent(headId, studentId) {
  const head = await model.user(headId, 'department_head', db);
  const student = await model.user(id(studentId), 'student', db);
  sameDepartment(student, head);
  return { student, assignment: await model.active(student.id, db), activeManuscripts: await model.activeManuscripts(student.id, db) };
}
async function reassign(headId, studentId, body) {
  studentId = id(studentId);
  const input = reassignment(body);
  return transaction(async connection => {
    const head = await model.user(headId, 'department_head', connection, true);
    const student = await model.user(studentId, 'student', connection, true);
    sameDepartment(student, head);
    const previous = await model.active(studentId, connection, true);
    if ((previous?.id || null) !== input.expectedAssignmentId) fail('The assignment has changed. Refresh before making a decision.', 409);
    if (previous && previous.department_id !== head.department_id) fail('You cannot manage an adviser outside your department.', 403);
    let adviser = null;
    if (input.adviserId !== null) {
      adviser = await model.user(input.adviserId, 'adviser', connection, true);
      sameDepartment(student, adviser);
    }
    if ((previous?.adviser_id || null) === input.adviserId) fail('Select a different adviser or assignment.', 409);
    const manuscripts = await model.activeManuscripts(studentId, connection, true);
    const ids = manuscripts.map(manuscript => manuscript.id);
    if (ids.length && (input.reviewHandling !== 'retain-existing' || input.acknowledgedManuscriptIds.length !== ids.length ||
      ids.some(value => !input.acknowledgedManuscriptIds.includes(value)))) {
      fail('Review and explicitly retain the existing manuscript reviewers before changing this assignment.', 409, { activeManuscripts: manuscripts });
    }
    if (previous) await connection.execute('UPDATE student_adviser_assignments SET ended_at=UTC_TIMESTAMP() WHERE id=?', [previous.id]);
    let assignmentId;
    if (adviser) {
      const [created] = await connection.execute('INSERT INTO student_adviser_assignments(student_id,adviser_id,assigned_by) VALUES (?,?,?)', [studentId, adviser.id, headId]);
      assignmentId = created.insertId;
    }
    const pending = await model.latestRequest(studentId, connection);
    if (pending?.status === 'pending') await connection.execute("UPDATE adviser_join_requests SET status='cancelled',reviewed_at=UTC_TIMESTAMP(),reviewed_by=? WHERE id=?", [headId, pending.id]);
    const message = `Your adviser assignment was ${adviser ? 'changed to ' + adviser.first_name + ' ' + adviser.last_name : 'removed'} by your Department Head. Existing manuscript reviewers remain assigned.`;
    if (adviser) await model.notifyAssigned(connection, studentId, assignmentId, 'Adviser assignment changed', message + ' Department: ' + (adviser.department_name || 'Not recorded') + '.');
    else await model.notify(connection, studentId, 'Adviser assignment changed', message);
    const notifyAdvisers = new Set([previous?.adviser_id, adviser?.id, pending?.status === 'pending' ? pending.adviser_id : null].filter(Boolean));
    for (const target of notifyAdvisers) await model.notify(connection, target, 'Assignment changed by Department Head', `The assignment for ${student.first_name} ${student.last_name} was changed. Existing manuscript reviewers remain assigned.`);
    await model.log(connection, headId, 'adviser_assignment_changed', JSON.stringify({ studentId, previousAdviserId: previous?.adviser_id || null,
      adviserId: input.adviserId, reason: input.reason, reviewHandling: 'retain-existing', retainedManuscriptIds: ids }));
    return model.studentStatus(studentId, connection);
  });
}
module.exports = { status, join, adviserOverview, decide, headOverview, headStudent, reassign };
