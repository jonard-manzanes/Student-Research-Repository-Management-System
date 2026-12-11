const ELIGIBLE = require('./repositoryEligibility');
const FROM = `FROM manuscripts m LEFT JOIN users student ON student.id=m.student_id
  LEFT JOIN historical_imports historical ON historical.manuscript_id=m.id
  LEFT JOIN programs program ON program.id=COALESCE(historical.program_id,student.program_id)
  LEFT JOIN departments department ON department.id=COALESCE(historical.department_id,student.department_id)
  LEFT JOIN users adviser ON adviser.id=m.adviser_id
  LEFT JOIN manuscript_versions version ON version.manuscript_id=m.id AND version.version_number=m.current_version`;
const YEAR = 'COALESCE(historical.research_year,YEAR(COALESCE(m.approved_at,m.archived_at)))';
const FIELDS = `m.id,m.student_id,m.title,m.abstract,m.keywords,m.status AS manuscript_status,m.current_version,
  m.approved_at,m.archived_at,${YEAR} AS year,program.name AS program,department.name AS department,
  m.source_type,historical.authors AS historical_authors,historical.verification_id,historical.verified_at,historical.head_name,
  historical.access_level,historical.imported_at,
  COALESCE(historical.adviser_name,CONCAT(adviser.first_name,' ',adviser.last_name)) AS adviser,
  student.first_name,student.last_name,version.file_name,version.created_at AS version_created_at`;
function scope(options = {}) {
  let sql = ELIGIBLE;
  const values = [];
  // Historical metadata follows the same public discovery policy as approved student records.
  // ELIGIBLE still requires publication permission for historical imports.
  for (const [key, column] of [['program', 'program.name'], ['department', 'department.name'], ['year', YEAR]]) {
    if (options[key]) { sql += ' AND ' + column + '=?'; values.push(options[key]); }
  }
  for (const term of (options.search || '').split(/\s+/).filter(Boolean)) {
    const pattern = '%' + term.replace(/[!%_]/g, value => '!' + value) + '%';
    sql += ` AND (m.title LIKE ? ESCAPE '!' OR m.keywords LIKE ? ESCAPE '!' OR m.abstract LIKE ? ESCAPE '!'
      OR CONCAT(student.first_name,' ',student.last_name) LIKE ? ESCAPE '!'
      OR program.name LIKE ? ESCAPE '!' OR department.name LIKE ? ESCAPE '!'
      OR CAST(historical.authors AS CHAR) LIKE ? ESCAPE '!' OR historical.adviser_name LIKE ? ESCAPE '!'
      OR EXISTS (SELECT 1 FROM manuscript_members mm INNER JOIN users member ON member.id=mm.student_id
        WHERE mm.manuscript_id=m.id AND CONCAT(member.first_name,' ',member.last_name) LIKE ? ESCAPE '!'))`;
    values.push(...Array(9).fill(pattern));
  }
  return { sql, values };
}
async function present(rows, connection) {
  if (!rows.length) return [];
  const [members] = await connection.execute(`SELECT mm.manuscript_id,u.id,u.first_name,u.last_name,mm.author_name,mm.is_lead
    FROM manuscript_members mm LEFT JOIN users u ON u.id=mm.student_id
    WHERE mm.manuscript_id IN (${rows.map(() => '?').join(',')}) ORDER BY mm.is_lead DESC,u.last_name,u.first_name,u.id`, rows.map(row => row.id));
  return rows.map(row => {
    const people = new Map();
    if (row.student_id) people.set(row.student_id, { id: row.student_id, first_name: row.first_name, last_name: row.last_name, is_lead: 1 });
    for (const member of members.filter(member => member.manuscript_id === row.id)) {
      const { manuscript_id, ...person } = member;
      if (person.id == null) {
        const name = person.author_name || '';
        if (name) people.set(`name:${name.toLowerCase()}`, { ...person, id: null, first_name: '', last_name: '', author_name: name });
      } else if (!people.has(person.id)) people.set(person.id, person);
    }
    const { student_id, first_name, last_name, ...record } = row;
    return { ...record, id: String(row.id), status: 'Restricted', domain: null,
      members: [...people.values()], authors: row.source_type === 'historical_import'
        ? (Array.isArray(row.historical_authors) ? row.historical_authors : JSON.parse(row.historical_authors))
        : [...people.values()].map(person => person.author_name || (person.first_name + ' ' + person.last_name).trim()),
      keywords: parseKeywords(row.keywords) };
  });
}
function parseKeywords(value) {
  if (!value) return [];
  let words;
  try { words = JSON.parse(value); } catch { words = value.split(','); }
  if (!Array.isArray(words)) words = value.split(',');
  return [...new Set(words.filter(word => typeof word === 'string').map(word => word.trim()).filter(Boolean))];
}
async function filters(connection) {
  const [rows] = await connection.execute(`SELECT DISTINCT program.name AS program,department.name AS department,${YEAR} AS year ${FROM} WHERE ${ELIGIBLE}`);
  const values = key => [...new Set(rows.map(row => row[key]).filter(value => value != null && value !== '').map(String))];
  return { program: values('program').sort(), department: values('department').sort(), year: values('year').sort((a,b) => Number(b)-Number(a)), domain: [], access: rows.length ? ['Institutional'] : [] };
}
async function list(options, connection) {
  const where = scope(options);
  const [counts] = await connection.execute(`SELECT COUNT(*) AS total ${FROM} WHERE ${where.sql}`, where.values);
  const total = Number(counts[0].total), totalPages = Math.ceil(total / options.pageSize);
  const page = Math.min(options.page, Math.max(1,totalPages));
  const [rows] = await connection.execute(`SELECT ${FIELDS} ${FROM} WHERE ${where.sql}
    ORDER BY m.updated_at DESC,m.id DESC LIMIT ${options.pageSize} OFFSET ${(page-1)*options.pageSize}`, where.values);
  return { items: await present(rows,connection), pagination: { page,pageSize:options.pageSize,total,totalPages }, filters: await filters(connection) };
}
async function detail(id,connection) {
  const [rows] = await connection.execute(`SELECT ${FIELDS} ${FROM} WHERE m.id=? AND ${ELIGIBLE}`, [id]);
  if (!rows.length) { const error = new Error('Research not found in the repository.'); error.statusCode=404; throw error; }
  return (await present(rows,connection))[0];
}
async function file(id,connection) {
  const [rows] = await connection.execute(`SELECT version.id,version.version_number,version.document_sha256,version.file_name,version.file_url ${FROM} WHERE m.id=? AND ${ELIGIBLE}`, [id]);
  if (!rows[0]?.file_url) { const error=new Error('The repository PDF is unavailable.'); error.statusCode=404; throw error; }
  return rows[0];
}
module.exports = { list,detail,file };
