const { readSnapshot } = require('./studentManuscriptModel');
const { fail } = require('../validators/adminAnalyticsValidation');
const APPROVED = new Set(['approved', 'archived']);
const RETURNED = new Set(['revision_required', 'department_head_revision_required']);
const PENDING = new Set(['submitted', 'under_adviser_review', 'adviser_approved', 'under_department_head_review', 'pending_verification']);
const METRICS = ['students','advisers','heads','submitted','approved','pending','returned'];
const NOTES = [
  'Manuscripts exclude drafts and are counted once by their lead author’s current department/program; historical imports use their recorded department/program.',
  'Approved includes approved and archived. Returned includes adviser/head revision requests. Pending includes submissions, active reviews, adviser approval and pending verification. Repository verified and rejected remain separate statuses.',
  'Semester uses the lead author’s matching enrollment batch, manuscript academic year and effective enrollment dates at submission. Records without that evidence are excluded when a semester is selected; overlapping batches never duplicate counts.',
  'Account counts include registered accounts, including inactive accounts. Academic-period filters select students with matching enrollment. Date ranges select account creation dates and manuscript submission dates independently. Status applies only to manuscripts. Staff counts cover the selected department(s); staff are not assigned to programs in this schema.',
  'Approval rate = approved / all matching non-draft manuscripts × 100; zero submissions = 0%. Missing submission dates are shown as Not recorded in trends and excluded by date or semester filters.',
];
async function authorize(connection, adminId) {
  const [rows] = await connection.execute("SELECT id FROM users WHERE id=? AND role IN ('admin','administrator') AND is_active=1", [adminId]);
  if (!rows.length) fail('An active administrator account is required.', 403);
}
// One-to-one joins only. Never join memberships, versions or enrollment rows into the count.
function manuscriptScope(filters) {
  const conditions = ["m.status<>'draft'"], values = [];
  for (const [value, expression] of [[filters.departmentId,'COALESCE(h.department_id,s.department_id)'],[filters.programId,'COALESCE(h.program_id,s.program_id)'],[filters.academicYear,'m.academic_year'],[filters.status,'m.status']]) {
    if (value) { conditions.push(expression + '=?'); values.push(value); }
  }
  if (filters.from) { conditions.push('m.submitted_at>=?'); values.push(filters.from); }
  if (filters.to) { conditions.push('m.submitted_at<DATE_ADD(?,INTERVAL 1 DAY)'); values.push(filters.to); }
  if (filters.semester) {
    conditions.push(`EXISTS (SELECT 1 FROM enrollment_records er JOIN enrollment_batches eb ON eb.id=er.batch_id
      WHERE er.email=s.email AND eb.department_id=s.department_id AND eb.academic_year=m.academic_year
      AND eb.semester=? AND m.submitted_at>=COALESCE(er.start_date,eb.start_date)
      AND m.submitted_at<DATE_ADD(COALESCE(er.expiration_date,eb.expiration_date),INTERVAL 1 DAY))`);
    values.push(filters.semester);
  }
  return { sql: conditions.join(' AND '), values };
}
function accountScope(filters, selectedDepartment) {
  const conditions = ["u.role IN ('student','adviser','department_head')"], values = [];
  if (selectedDepartment) { conditions.push('u.department_id=?'); values.push(selectedDepartment); }
  if (filters.programId) { conditions.push("(u.role<>'student' OR u.program_id=?)"); values.push(filters.programId); }
  if (filters.from) { conditions.push('u.created_at>=?'); values.push(filters.from); }
  if (filters.to) { conditions.push('u.created_at<DATE_ADD(?,INTERVAL 1 DAY)'); values.push(filters.to); }
  if (filters.academicYear || filters.semester) {
    let enrollment = 'er.email=u.email AND eb.department_id=u.department_id';
    if (filters.academicYear) { enrollment += ' AND eb.academic_year=?'; values.push(filters.academicYear); }
    if (filters.semester) { enrollment += ' AND eb.semester=?'; values.push(filters.semester); }
    conditions.push("(u.role<>'student' OR EXISTS (SELECT 1 FROM enrollment_records er JOIN enrollment_batches eb ON eb.id=er.batch_id WHERE " + enrollment + '))');
  }
  return { sql: conditions.join(' AND '), values };
}
function empty(id, name, departmentId = null) {
  return { id, name, departmentId, programs: 0, ...Object.fromEntries(METRICS.map(key => [key,0])), approvalRate: 0 };
}
function addManuscripts(target, row) {
  const count = Number(row.count);
  target.submitted += count;
  if (APPROVED.has(row.status)) target.approved += count;
  if (PENDING.has(row.status)) target.pending += count;
  if (RETURNED.has(row.status)) target.returned += count;
}
function grouped(rows, key) {
  const counts = new Map();
  for (const row of rows) { const label = row[key] || 'Not recorded'; counts.set(label,(counts.get(label) || 0) + Number(row.count)); }
  return [...counts].sort(([a],[b]) => a.localeCompare(b)).map(([label,count]) => ({label,count}));
}
function trend(rows, key) {
  const counts=grouped(rows,key), recorded=counts.filter(r=>r.label!=='Not recorded');
  if(!recorded.length)return counts;
  const monthly=key==='month';
  const index=label=>monthly?Number(label.slice(0,4))*12+Number(label.slice(5,7))-1:Number(label);
  const byLabel=new Map(recorded.map(r=>[r.label,r.count])), result=[];
  for(let value=index(recorded[0].label);value<=index(recorded[recorded.length-1].label);value++){
    const label=monthly?String(Math.floor(value/12)).padStart(4,'0')+'-'+String(value%12+1).padStart(2,'0'):String(value);
    result.push({label,count:byLabel.get(label)||0});
  }
  return [...result,...counts.filter(r=>r.label==='Not recorded')];
}
function build(departments, programs, accounts, manuscripts) {
  const departmentRows = departments.map(d => empty(Number(d.id),d.name));
  const programRows = programs.map(p => empty(Number(p.id),p.name,Number(p.department_id)));
  const departmentMap = new Map(departmentRows.map(d => [d.id,d]));
  const programMap = new Map(programRows.map(p => [p.id,p]));
  for (const p of programRows) { const d = departmentMap.get(p.departmentId); if (d) d.programs++; }
  const summary = { departments: departments.length, programs: programs.length, ...Object.fromEntries(METRICS.map(key => [key,0])) };
  for (const row of accounts) {
    const key = {student:'students',adviser:'advisers',department_head:'heads'}[row.role];
    const count = Number(row.count); summary[key] += count;
    const d = departmentMap.get(Number(row.department_id)); if (d) d[key] += count;
    const p = programMap.get(Number(row.program_id)); if (p && row.role === 'student') p.students += count;
  }
  for (const row of manuscripts) {
    addManuscripts(summary,row);
    const d = departmentMap.get(Number(row.department_id)); if (d) addManuscripts(d,row);
    const p = programMap.get(Number(row.program_id)); if (p) addManuscripts(p,row);
  }
  for (const row of [...departmentRows,...programRows]) row.approvalRate = row.submitted ? row.approved / row.submitted * 100 : 0;
  return { summary, departments: departmentRows, programs: programRows,
    charts: { statuses: grouped(manuscripts,'status'), monthly: trend(manuscripts,'month'), yearly: trend(manuscripts,'year') },
    unassigned: { manuscripts: manuscripts.filter(r => !departmentMap.has(Number(r.department_id))).reduce((sum,r) => sum + Number(r.count),0),
      programs: manuscripts.filter(r => !programMap.has(Number(r.program_id))).reduce((sum,r) => sum + Number(r.count),0) },
  };
}
async function analytics(adminId, filters, snapshot = readSnapshot) {
  return snapshot(async connection => {
    await authorize(connection,adminId);
    const [departments] = await connection.execute('SELECT id,name FROM departments ORDER BY name,id');
    const [programs] = await connection.execute('SELECT id,name,department_id FROM programs ORDER BY name,id');
    const program = filters.programId ? programs.find(p => Number(p.id) === filters.programId) : null;
    if (filters.departmentId && !departments.some(d => Number(d.id) === filters.departmentId)) fail('Department not found.');
    if (filters.programId && (!program || (filters.departmentId && Number(program.department_id) !== filters.departmentId))) fail('Program does not belong to the selected department.');
    const selectedDepartment = filters.departmentId || (program ? Number(program.department_id) : null);
    const [periods] = await connection.execute(`SELECT DISTINCT academic_year,semester FROM enrollment_batches
      UNION SELECT DISTINCT academic_year,NULL AS semester FROM manuscripts WHERE status<>'draft' AND academic_year IS NOT NULL`);
    if (filters.academicYear && !periods.some(p => p.academic_year === filters.academicYear)) fail('Academic year not found.');
    if (filters.semester && !periods.some(p => p.semester === filters.semester && (!filters.academicYear || p.academic_year === filters.academicYear))) fail('Semester not found for this academic year.');
    const scope = manuscriptScope(filters), people = accountScope(filters,selectedDepartment);
    const [accounts] = await connection.execute(`SELECT u.department_id,u.program_id,u.role,COUNT(*) AS count FROM users u WHERE ${people.sql} GROUP BY u.department_id,u.program_id,u.role`,people.values);
    const [manuscripts] = await connection.execute(`SELECT COALESCE(h.department_id,s.department_id) AS department_id,
      COALESCE(h.program_id,s.program_id) AS program_id,m.status,
      DATE_FORMAT(m.submitted_at,'%Y-%m') AS month,CAST(YEAR(m.submitted_at) AS CHAR) AS year,
      m.academic_year,COUNT(*) AS count FROM manuscripts m
      LEFT JOIN users s ON s.id=m.student_id LEFT JOIN historical_imports h ON h.manuscript_id=m.id
      WHERE ${scope.sql} GROUP BY COALESCE(h.department_id,s.department_id),COALESCE(h.program_id,s.program_id),m.status,month,year,m.academic_year`,scope.values);
    const result = build(departments.filter(d => !selectedDepartment || Number(d.id) === selectedDepartment),
      programs.filter(p => (!selectedDepartment || Number(p.department_id) === selectedDepartment) && (!filters.programId || Number(p.id) === filters.programId)), accounts, manuscripts);
    return { ...result, academicPeriods: grouped(manuscripts,'academic_year'), appliedFilters: filters,
      generatedAt: new Date().toISOString(), notes: NOTES,
      options: { departments, programs, academicYears: [...new Set(periods.map(p => p.academic_year).filter(Boolean))].sort().reverse(),
        semesters: [...new Set(periods.map(p => p.semester).filter(Boolean))].sort(), periods: periods.filter(p => p.semester) } };
  });
}
module.exports = { analytics, authorize, build, manuscriptScope, accountScope, NOTES };
