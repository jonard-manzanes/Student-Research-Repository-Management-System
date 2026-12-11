const { positiveInteger } = require('./studentManuscriptValidation');
const STATUSES = ['submitted','under_adviser_review','revision_required','adviser_approved','under_department_head_review','department_head_revision_required','approved','archived','rejected','pending_verification','repository_verified'];
const REPORT_TYPES = {
  institution: 'Institution-wide research report', department: 'Department performance report',
  program: 'Program research output report', people: 'Student and adviser statistics report',
  status: 'Manuscript status report', period: 'Academic period report',
};
function fail(message, statusCode = 400) { throw Object.assign(new Error(message), { statusCode }); }
function text(value, name, max = 100) {
  if (value == null) return '';
  if (typeof value !== 'string' || value.length > max) fail('Invalid ' + name + '.');
  return value.trim();
}
function date(value, name) {
  const result = text(value, name, 10);
  if (!result) return '';
  const parsed = new Date(result + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10) !== result) fail('Invalid ' + name + '.');
  return result;
}
function parse(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Invalid analytics filters.');
  const departmentId = input.departmentId ? positiveInteger(input.departmentId, 'department') : null;
  const programId = input.programId ? positiveInteger(input.programId, 'program') : null;
  const academicYear = text(input.academicYear, 'academic year', 20);
  const semester = text(input.semester, 'semester', 30);
  const status = text(input.status, 'status', 50);
  if (status && !STATUSES.includes(status)) fail('Invalid manuscript status.');
  const from = date(input.from, 'start date'), to = date(input.to, 'end date');
  if (from && to && from > to) fail('Start date must not be after end date.');
  return { departmentId, programId, academicYear, semester, status, from, to };
}
function report(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Invalid report options.');
  const type = text(input.type, 'report type');
  if (!Object.hasOwn(REPORT_TYPES, type)) fail('Select a valid report type.');
  return { ...parse(input), type };
}
module.exports = { parse, report, STATUSES, REPORT_TYPES, fail };
