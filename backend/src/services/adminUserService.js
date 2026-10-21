const db = require('../db/database');
const bcrypt = require('bcryptjs');
const { capitalizePersonName } = require('../utils/personName');
function fail(message, statusCode = 400) { throw Object.assign(new Error(message), { statusCode }); }
async function authorize(connection, id) {
  const [rows] = await connection.execute("SELECT id FROM users WHERE id=? AND role IN ('admin','administrator') AND is_active=1", [id]);
  if (!rows.length) fail('An active administrator account is required.', 403);
}
async function list(adminId) {
  await authorize(db, adminId);
  const [rows] = await db.execute('SELECT id,first_name,last_name,email,role,is_active,account_status,rejection_reason,department_id,program_id,created_at FROM users ORDER BY created_at DESC,id DESC');
  const [departments] = await db.execute('SELECT id,name,code FROM departments ORDER BY name');
  const [programs] = await db.execute('SELECT id,name,code,department_id FROM programs ORDER BY name');
  return {
    users: rows.map(u => ({ id: String(u.id), firstName: u.first_name, lastName: u.last_name, email: u.email,
      accountStatus: u.account_status, rejectionReason: u.rejection_reason,
      role: u.role === 'admin' ? 'administrator' : u.role, status: u.is_active ? 'Active' : 'Inactive',
      departmentId: u.department_id == null ? null : String(u.department_id), programId: u.program_id == null ? null : String(u.program_id), createdAt: u.created_at })),
    departments: departments.map(d => ({ ...d, id: String(d.id), code: d.code || d.name })),
    programs: programs.map(p => ({ id: String(p.id), name: p.name, code: p.code || p.name, departmentId: String(p.department_id) })),
  };
}
function validate(input, creating) {
  if (!input || typeof input !== 'object') fail('User information is required.');
  for (const key of ['firstName','lastName']) if (typeof input[key] !== 'string' || !input[key].trim() || input[key].trim().length > 100) fail('First and last names must contain 1–100 characters.');
  if (typeof input.email !== 'string' || input.email.length > 254 || !/^[^\s@]+@evsu\.edu\.ph$/i.test(input.email.trim())) fail('Use an EVSU email ending in @evsu.edu.ph.');
  if (!['student','adviser','department_head','administrator'].includes(input.role)) fail('Select a valid role.');
  if (!['Active','Inactive'].includes(input.status)) fail('Select a valid account status.');
  if (creating || input.password) {
    if (typeof input.password !== 'string' || Buffer.byteLength(input.password) < 8 || Buffer.byteLength(input.password) > 72) fail('Password must be between 8 and 72 bytes.');
  }
  for (const key of ['departmentId','programId']) if (input[key] != null && (!/^\d+$/.test(String(input[key])) || !Number.isSafeInteger(Number(input[key])) || Number(input[key]) < 1)) fail('Invalid academic selection.');
}
async function save(adminId, id, input) {
  validate(input, !id);
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    // Serialize administrator edits to prevent concurrent removal of the last administrator.
    await connection.execute("SELECT id FROM users WHERE role IN ('admin','administrator') ORDER BY id FOR UPDATE");
    await authorize(connection, adminId);
    let current;
    if (id) {
      const [rows] = await connection.execute('SELECT id,role,is_active FROM users WHERE id=? FOR UPDATE', [id]);
      current = rows[0];
      if (!current) fail('Account not found.', 404);
      if (String(id) === String(adminId) && (input.status !== 'Active' || input.role !== 'administrator')) fail('You cannot deactivate or remove your own administrator access.', 409);
      const currentRole = current.role === 'admin' ? 'administrator' : current.role;
      if (currentRole !== input.role) {
        const [[linked]] = await connection.execute(`SELECT (
          (SELECT COUNT(*) FROM manuscripts WHERE student_id=? OR adviser_id=? OR department_head_id=?) +
          (SELECT COUNT(*) FROM reviews WHERE reviewer_id=?) +
          (SELECT COUNT(*) FROM manuscript_members WHERE student_id=?) +
          (SELECT COUNT(*) FROM student_adviser_assignments WHERE student_id=? OR adviser_id=?) +
          (SELECT COUNT(*) FROM adviser_join_requests WHERE student_id=? OR adviser_id=?) +
          (SELECT COUNT(*) FROM adviser_join_codes WHERE adviser_id=?)) AS total`, [id,id,id,id,id,id,id,id,id,id]);
        if (Number(linked.total)) fail('This account has manuscript, review or adviser assignment history. Its role cannot be changed.', 409);
      }
      if (currentRole === 'administrator' && (input.role !== 'administrator' || input.status !== 'Active')) {
        const [[counts]] = await connection.execute("SELECT COUNT(*) AS total FROM users WHERE role IN ('admin','administrator') AND is_active=1 AND id<>?", [id]);
        if (!Number(counts.total)) fail('At least one active administrator is required.', 409);
      }
    }
    const departmentId = input.role === 'administrator' ? null : input.departmentId;
    const programId = input.role === 'student' ? input.programId : null;
    if (input.role !== 'administrator') {
      const [departments] = await connection.execute('SELECT id FROM departments WHERE id=?', [departmentId || null]);
      if (!departments.length) fail('Select a valid department.');
    }
    if (input.role === 'student') {
      const [programs] = await connection.execute('SELECT id FROM programs WHERE id=? AND department_id=?', [programId || null, departmentId]);
      if (!programs.length) fail('Select a program belonging to the department.');
    }
    const [columns] = await connection.query("SHOW COLUMNS FROM users LIKE 'role'");
    const role = input.role === 'administrator' && !columns[0].Type.includes("'administrator'") ? 'admin' : input.role;
    const firstName = id ? input.firstName.trim() : capitalizePersonName(input.firstName);
    const lastName = id ? input.lastName.trim() : capitalizePersonName(input.lastName);
    const values = [firstName,lastName,input.email.trim().toLowerCase(),role,input.status === 'Active' ? 1 : 0,departmentId,programId];
    const passwordHash = input.password ? await bcrypt.hash(input.password,12) : null;
    if (id) {
      await connection.execute('UPDATE users SET first_name=?,last_name=?,email=?,role=?,is_active=?,department_id=?,program_id=?' + (passwordHash ? ',password_hash=?' : '') + ' WHERE id=?', [...values,...(passwordHash ? [passwordHash] : []),id]);
    } else {
      const [result] = await connection.execute('INSERT INTO users(first_name,last_name,email,role,is_active,department_id,program_id,password_hash) VALUES(?,?,?,?,?,?,?,?)', [...values,passwordHash]);
      id = result.insertId;
    }
    await connection.execute('INSERT INTO activity_logs(user_id,action,description) VALUES(?,?,?)', [adminId,current ? 'user_updated' : 'user_created', `Account ${id}; role ${input.role}; status ${input.status}.`]);
    await connection.commit();
    return { id: String(id) };
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') fail('Another account already uses this email address.', 409);
    throw error;
  } finally { connection.release(); }
}
module.exports = { list, save, validate };
