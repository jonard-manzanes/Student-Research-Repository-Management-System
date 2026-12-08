const db = require('../db/database');
const { evaluate, today, normalizeEmail } = require('./enrollmentEligibilityService');
const { validateRecords } = require('./enrollmentImportService');
function fail(message, statusCode = 400) { throw Object.assign(new Error(message), { statusCode }); }
function id(value) { const n = Number(value); if (!Number.isSafeInteger(n) || n < 1) fail('Invalid identifier.'); return n; }
function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10) !== value) fail('Use a valid YYYY-MM-DD date.');
  return value;
}
function period(input) {
  const start = date(input.start_date);
  let end = input.expiration_date;
  if (input.months !== undefined && input.months !== 'custom') {
    const months = Number(input.months);
    if (![3,4,5,6,8,12].includes(months)) fail('Choose a supported validity period.');
    const d = new Date(start), day = d.getUTCDate();
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + months);
    const last = new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
    d.setUTCDate(Math.min(day,last)); end = d.toISOString().slice(0,10);
  }
  end = date(end);
  if (end < start) fail('Expiration must be on or after the start date.');
  return { start, end };
}
async function headScope(userId, c = db) {
  const [rows] = await c.execute("SELECT u.department_id,d.enrollment_enforced FROM users u JOIN departments d ON d.id=u.department_id WHERE u.id=? AND u.role='department_head' AND u.is_active=1", [userId]);
  if (!rows.length) fail('An assigned Department Head is required.',403);
  return rows[0];
}
async function audit(c, userId, action, description) {
  await c.execute('INSERT INTO activity_logs(user_id,action,description) VALUES(?,?,?)', [userId,'enrollment_' + action, description]);
}
async function transaction(userId, action, work) {
  const c = await db.getConnection();
  let departmentId, committed = false;
  try {
    await c.beginTransaction();
    const scope = await headScope(userId,c); departmentId = scope.department_id;
    // Serialize enrollment mutations and rollout changes within a department.
    await c.execute('SELECT id FROM departments WHERE id=? FOR UPDATE', [departmentId]);
    const result = await work(c,scope);
    await audit(c,userId,action,JSON.stringify({ departmentId, ...result }));
    await c.commit();
    committed = true;
    return result;
  } catch (error) { await c.rollback(); if (error.code === 'ER_DUP_ENTRY') fail('This email already exists in the selected batch.',409); throw error; }
  finally {
    c.release();
    if (committed) await require('./enrollmentNotificationService').reconcile(departmentId,{deliver:false}).catch(error => console.error('Enrollment reconciliation failed:',error.code || error.message));
  }
}
async function batch(c, batchId, departmentId) {
  const [rows] = await c.execute('SELECT id FROM enrollment_batches WHERE id=? AND department_id=?', [id(batchId),departmentId]);
  if (!rows.length) fail('Enrollment batch not found.',404);
}
async function insertRecords(c,batchId,records) {
  for (const r of records) await c.execute('INSERT INTO enrollment_records(batch_id,first_name,middle_name,last_name,email) VALUES(?,?,?,?,?)', [batchId,r.first_name,r.middle_name || null,r.last_name,r.email]);
}
function checked(input) {
  const result = validateRecords(input);
  if (result.errors.length) fail(result.errors.map(e => 'Row ' + e.row + ': ' + e.message).join('\n'));
  return result.records;
}
async function importBatch(userId,input) {
  const records = checked(input.records), dates = period(input);
  for (const [field,max] of [['name',150],['academic_year',20],['semester',30]]) if (typeof input[field] !== 'string' || !input[field].trim() || input[field].trim().length > max) fail('Provide a valid ' + field + '.');
  return transaction(userId,'import',async (c,scope) => {
    const [result] = await c.execute('INSERT INTO enrollment_batches(department_id,name,academic_year,semester,start_date,expiration_date,uploaded_by) VALUES(?,?,?,?,?,?,?)', [scope.department_id,input.name.trim(),input.academic_year.trim(),input.semester.trim(),dates.start,dates.end,userId]);
    await insertRecords(c,result.insertId,records);
    return { id: result.insertId, imported: records.length };
  });
}
async function addStudent(userId,input) {
  const records = checked([input]);
  return transaction(userId,'add',async(c,scope) => { await batch(c,input.batch_id,scope.department_id); await insertRecords(c,id(input.batch_id),records); return { batchId: id(input.batch_id), added: 1 }; });
}
async function editRecord(userId,recordId,input) {
  return transaction(userId,'record_updated',async(c,scope) => {
    const [rows] = await c.execute("SELECT r.*,DATE_FORMAT(r.start_date,'%Y-%m-%d') start_date,DATE_FORMAT(r.expiration_date,'%Y-%m-%d') expiration_date FROM enrollment_records r JOIN enrollment_batches b ON b.id=r.batch_id WHERE r.id=? AND b.department_id=? FOR UPDATE", [id(recordId),scope.department_id]);
    if (!rows.length) fail('Enrollment record not found.',404);
    const record = rows[0];
    const updated = checked([{ ...record,...input }])[0];
    if (input.revoked !== undefined && typeof input.revoked !== 'boolean') fail('revoked must be a boolean.');
    const start = input.start_date !== undefined ? (input.start_date === null ? null : date(input.start_date)) : record.start_date;
    const end = input.expiration_date !== undefined ? (input.expiration_date === null ? null : date(input.expiration_date)) : record.expiration_date;
    const [[bounds]] = await c.execute("SELECT DATE_FORMAT(start_date,'%Y-%m-%d') start_date,DATE_FORMAT(expiration_date,'%Y-%m-%d') expiration_date FROM enrollment_batches WHERE id=?",[record.batch_id]);
    if ((end || bounds.expiration_date) < (start || bounds.start_date)) fail('Expiration must be on or after the start date.');
    await c.execute('UPDATE enrollment_records SET first_name=?,middle_name=?,last_name=?,email=?,revoked=?,start_date=?,expiration_date=? WHERE id=?', [updated.first_name,updated.middle_name || null,updated.last_name,updated.email,input.revoked === undefined ? record.revoked : Number(input.revoked),start || null,end || null,record.id]);
    return { id: record.id, revoked: input.revoked ?? Boolean(record.revoked) };
  });
}
async function editBatch(userId,batchId,input) {
  const dates = period(input);
  return transaction(userId,'batch_validity',async(c,scope) => {
    await batch(c,batchId,scope.department_id);
    await c.execute('UPDATE enrollment_batches SET start_date=?,expiration_date=? WHERE id=?',[dates.start,dates.end,id(batchId)]);
    return { id:id(batchId), ...dates };
  });
}
async function restrictStudent(userId,studentId,input) {
  if (typeof input.restricted !== 'boolean') fail('restricted must be a boolean.');
  return transaction(userId,input.restricted ? 'student_revoked' : 'student_restored',async(c,scope) => {
    const [rows] = await c.execute("SELECT id FROM users WHERE id=? AND role='student' AND department_id=?",[id(studentId),scope.department_id]);
    if (!rows.length) fail('Student not found.',404);
    await c.execute('INSERT INTO enrollment_student_state(user_id,restricted) VALUES(?,?) ON DUPLICATE KEY UPDATE restricted=VALUES(restricted)',[id(studentId),Number(input.restricted)]);
    return { id:id(studentId), restricted:input.restricted };
  });
}
async function enforcement(userId,input) {
  // A deliberate one-way rollout prevents disabling enforcement to bypass a restriction.
  if (input.enabled !== true) fail('Enrollment enforcement can only be enabled.');
  return transaction(userId,'enforcement_enabled',async(c,scope) => {
    const [batches] = await c.execute('SELECT id FROM enrollment_batches WHERE department_id=? LIMIT 1',[scope.department_id]);
    if (!batches.length) fail('Prepare an enrollment batch before enabling enforcement.');
    await c.execute('UPDATE departments SET enrollment_enforced=1 WHERE id=?',[scope.department_id]);
    return { enabled:true };
  });
}
async function list(userId,query = {}) {
  const scope = await headScope(userId);
  const [batches] = await db.execute(`SELECT b.*,DATE_FORMAT(b.start_date,'%Y-%m-%d') start_date,DATE_FORMAT(b.expiration_date,'%Y-%m-%d') expiration_date,
    CONCAT(u.first_name,' ',u.last_name) uploaded_by_name,COUNT(r.id) total_students
    FROM enrollment_batches b JOIN users u ON u.id=b.uploaded_by LEFT JOIN enrollment_records r ON r.batch_id=b.id
    WHERE b.department_id=? GROUP BY b.id,u.first_name,u.last_name ORDER BY b.id DESC`,[scope.department_id]);
  const [records] = await db.execute(`SELECT r.*,b.name batch_name,b.academic_year,b.semester,b.department_id,
    DATE_FORMAT(COALESCE(r.start_date,b.start_date),'%Y-%m-%d') start_date,
    DATE_FORMAT(COALESCE(r.expiration_date,b.expiration_date),'%Y-%m-%d') expiration_date
    FROM enrollment_records r JOIN enrollment_batches b ON b.id=r.batch_id WHERE b.department_id=? ORDER BY r.id DESC`,[scope.department_id]);
  const [users] = await db.execute("SELECT id,first_name,last_name,middle_initial,email,email_verified_at,is_active,department_id FROM users WHERE role='student' AND (department_id=? OR email IN (SELECT r.email FROM enrollment_records r JOIN enrollment_batches b ON b.id=r.batch_id WHERE b.department_id=?))",[scope.department_id,scope.department_id]);
  const [states] = await db.execute('SELECT s.user_id,s.restricted FROM enrollment_student_state s JOIN users u ON u.id=s.user_id WHERE u.department_id=?',[scope.department_id]);
  const restricted = new Set(states.filter(s => Number(s.restricted)).map(s => s.user_id));
  const byEmail = new Map();
  for (const record of records) { if (!byEmail.has(record.email)) byEmail.set(record.email,[]); byEmail.get(record.email).push(record); }
  const results = new Map();
  for (const user of users) results.set(user.id,evaluate(user,byEmail.get(normalizeEmail(user.email)) || [],restricted.has(user.id)));
  const items = [];
  for (const r of records) {
    const user = users.find(u => normalizeEmail(u.email) === r.email);
    const ownUser = user && Number(user.department_id) === Number(scope.department_id);
    const result = user ? results.get(user.id) : null;
    const review = user ? Boolean(evaluate(user,[r]).review) : false;
    const status = Number(r.revoked) ? 'revoked' : r.start_date > today() ? 'upcoming' : r.expiration_date < today() ? 'expired' : review ? 'pending' : 'verified';
    items.push({ ...r, user_id:ownUser ? user.id : null, student_restricted:result?.restricted || false, registration_status:user ? 'Registered' : 'Not Registered', email_status:user?.email_verified_at ? 'Verified' : 'Unverified', account_status:ownUser ? Number(user.is_active) ? 'Activated' : 'Deactivated' : null, status, eligibility_status:result?.status, review });
  }
  for (const u of users.filter(u => Number(u.department_id) === Number(scope.department_id) && !records.some(r => r.email === normalizeEmail(u.email)))) {
    const result = results.get(u.id);
    items.push({ id:null,user_id:u.id,first_name:u.first_name,middle_name:u.middle_initial,last_name:u.last_name,email:u.email,registration_status:'Registered',email_status:u.email_verified_at ? 'Verified':'Unverified',account_status:Number(u.is_active) ? 'Activated':'Deactivated',status:result.status,eligibility_status:result.status,student_restricted:result.restricted || false,review:result.review || false });
  }
  const distinct = [...new Map(items.map(r => [r.email,r])).values()];
  const summary = { total:distinct.filter(r => r.id).length,registered:distinct.filter(r => r.id && r.registration_status === 'Registered').length,unregistered:distinct.filter(r => r.registration_status !== 'Registered').length,pending:distinct.filter(r => r.eligibility_status === 'pending').length,restricted:distinct.filter(r => ['expired','revoked'].includes(r.eligibility_status || r.status)).length };
  const search = String(query.search || '').trim().toLowerCase();
  const filtered = items.filter(r => (!search || (r.first_name+' '+(r.middle_name || '')+' '+r.last_name+' '+r.email).toLowerCase().includes(search)) && (!query.status || (query.status === 'pending' ? r.eligibility_status === 'pending' : r.status === query.status)) && (!query.registration || r.registration_status === query.registration) && (!query.batch_id || String(r.batch_id) === String(query.batch_id)) && (!query.academic_year || r.academic_year === query.academic_year) && (!query.semester || r.semester === query.semester));
  const pageSize = [5,10,20].includes(Number(query.pageSize)) ? Number(query.pageSize) : 10;
  const totalPages = Math.max(1,Math.ceil(filtered.length/pageSize)),page = Math.min(totalPages,Math.max(1,Number.parseInt(query.page,10) || 1));
  return { enforced:Boolean(Number(scope.enrollment_enforced)),summary,batches:batches.map(b => ({...b,status:b.start_date > today() ? 'Upcoming' : b.expiration_date < today() ? 'Expired':'Active'})),items:filtered.slice((page-1)*pageSize,page*pageSize),pagination:{page,pageSize,total:filtered.length,totalPages} };
}
module.exports = { list,headScope,importBatch,addStudent,editRecord,editBatch,restrictStudent,enforcement,period };
