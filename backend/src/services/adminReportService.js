const crypto = require('node:crypto');
const model = require('../models/adminAnalyticsModel');
const db = require('../db/database');
const { REPORT_TYPES, fail } = require('../validators/adminAnalyticsValidation');
const snapshots = new Map();
const TTL = 10 * 60 * 1000;
const SUMMARY_LABELS = { departments:'Total departments', programs:'Total programs', students:'Registered students', advisers:'Research advisers', heads:'Department heads', submitted:'Submitted manuscripts', approved:'Approved manuscripts', pending:'Pending manuscripts', returned:'Returned manuscripts' };
const pretty = value => String(value).replaceAll('_',' ').replace(/\b\w/g, c => c.toUpperCase());
function sections(data, type) {
  const departmentNames = new Map(data.options.departments.map(d => [Number(d.id),d.name]));
  const department = { title:'Department performance', columns:['Department','Programs','Students','Advisers','Heads','Submitted','Approved','Pending','Returned','Approval rate'],
    rows:data.departments.map(d => [d.name,d.programs,d.students,d.advisers,d.heads,d.submitted,d.approved,d.pending,d.returned,d.approvalRate.toFixed(1)+'%']) };
  const program = { title:'Program research output', columns:['Department','Program','Students','Submitted','Approved','Pending','Returned','Approval rate'],
    rows:data.programs.map(p => [departmentNames.get(p.departmentId) || 'Not recorded',p.name,p.students,p.submitted,p.approved,p.pending,p.returned,p.approvalRate.toFixed(1)+'%']) };
  const grouped = (title,rows) => ({title,columns:['Category','Manuscripts'],rows:rows.map(r => [pretty(r.label),r.count])});
  const status = grouped('Manuscript status distribution',data.charts.statuses);
  const periods = [grouped('Academic year output',data.academicPeriods),grouped('Monthly submissions',data.charts.monthly),grouped('Yearly submissions',data.charts.yearly)];
  if (type === 'department') return [department,program];
  if (type === 'program') return [program];
  if (type === 'people') return [{title:'Registered students and staff by department',columns:['Department','Programs','Students','Advisers','Department heads'],rows:data.departments.map(d => [d.name,d.programs,d.students,d.advisers,d.heads])},
    {title:'Registered students by program',columns:['Department','Program','Students'],rows:data.programs.map(p => [departmentNames.get(p.departmentId) || 'Not recorded',p.name,p.students])}];
  if (type === 'status') return [status,department];
  if (type === 'period') return [...periods,department,program];
  return [department,program,status,...periods];
}
function present(data, type) {
  const filters = data.appliedFilters;
  const findName = (rows,id) => rows.find(r => Number(r.id) === id)?.name || 'All';
  return { reportTitle:REPORT_TYPES[type], type, generatedAt:data.generatedAt,
    filters:[['Department',findName(data.options.departments,filters.departmentId)],['Program',findName(data.options.programs,filters.programId)],
      ['Academic year',filters.academicYear || 'All'],['Semester',filters.semester || 'All'],['Status',filters.status ? pretty(filters.status) : 'All'],['Start date',filters.from || 'Any'],['End date (inclusive)',filters.to || 'Any']],
    summary:Object.entries(SUMMARY_LABELS).map(([key,label]) => ({label,value:data.summary[key]})),
    sections:sections(data,type), notes:[...data.notes,`Manuscripts without a matching department: ${data.unassigned.manuscripts}; without a matching program: ${data.unassigned.programs}. These are retained in institution-wide totals.`] };
}
async function generate(adminId, options) {
  const data = await model.analytics(adminId,options);
  const now = Date.now();
  for (const [id,entry] of snapshots) if (entry.expiresAt <= now) snapshots.delete(id);
  while (snapshots.size >= 100) snapshots.delete(snapshots.keys().next().value);
  const id = crypto.randomBytes(16).toString('hex');
  const report = { ...present(data,options.type), id, expiresAt:new Date(now+TTL).toISOString() };
  snapshots.set(id,{adminId:String(adminId),expiresAt:now+TTL,report});
  return report;
}
async function get(adminId, id) {
  await model.authorize(db,adminId);
  const entry = snapshots.get(id);
  if (!entry || entry.adminId !== String(adminId) || entry.expiresAt <= Date.now()) {
    if (entry?.expiresAt <= Date.now()) snapshots.delete(id);
    fail('Report unavailable or expired. Generate the report again.',404);
  }
  return entry.report;
}
// Quote every cell and neutralize spreadsheet formulas, including leading whitespace.
function cell(value) {
  let text = String(value ?? '');
  if (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"','""') + '"';
}
function csv(report) {
  const rows = [['Eastern Visayas State University'],['Ormoc Campus'],[report.reportTitle],['Generated at',report.generatedAt],
    ...report.filters,[],['Summary statistics'],['Metric','Count'],...report.summary.map(s => [s.label,s.value])];
  for (const section of report.sections) rows.push([],[section.title],section.columns,...section.rows);
  rows.push([],['Definitions and scope'],...report.notes.map(n => [n]));
  return '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
module.exports = { generate, get, present, csv, cell };
