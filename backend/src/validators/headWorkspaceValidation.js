const { positiveInteger } = require("./studentManuscriptValidation");
const STATUSES = ["submitted", "under_adviser_review", "revision_required", "adviser_approved", "under_department_head_review", "department_head_revision_required", "approved", "archived", "rejected"];
function invalid(message) { const error = new Error(message); error.statusCode = 400; throw error; }
function text(value, name, maximum = 200) {
  if (value === undefined) return "";
  if (typeof value !== "string" || value.length > maximum) invalid("Invalid " + name + ".");
  return value.trim();
}
function date(value, name) {
  if (!value) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) invalid("Invalid " + name + ".");
  const parsed = new Date(value + "T00:00:00Z");
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0,10) !== value) invalid("Invalid " + name + ".");
  return value;
}
function filters(query = {}, repository = false) {
  const search = text(query.search, "search");
  const status = text(query.status, "status") || "all";
  if (status !== "all" && !(repository ? ["approved","archived"] : STATUSES).includes(status)) invalid("Invalid manuscript status.");
  const programId = query.programId ? positiveInteger(query.programId, "program") : null;
  const academicYear = text(query.academicYear, "academic year", 9);
  if (academicYear && (!/^\d{4}-\d{4}$/.test(academicYear) || Number(academicYear.slice(5)) !== Number(academicYear.slice(0,4)) + 1)) invalid("Academic years must be consecutive.");
  const from = date(text(query.from,"start date",10), "start date");
  const to = date(text(query.to,"end date",10), "end date");
  if (from && to && from > to) invalid("Start date must not be after end date.");
  const year = query.year ? positiveInteger(query.year, "research year", undefined, 9999) : null;
  if (year && year < 1900) invalid("Invalid research year.");
  return { search, status, programId, academicYear, from, to, year };
}
function list(query, repository = false) {
  return { ...filters(query, repository), page: positiveInteger(query.page,"page",1,1000000), pageSize: positiveInteger(query.pageSize,"page size",10,50) };
}
function notifications(query) {
  const state = text(query.state,"notification state") || "all";
  if (!["all","read","unread"].includes(state)) invalid("Invalid notification state.");
  return { state, page: positiveInteger(query.page,"page",1,1000000), pageSize: positiveInteger(query.pageSize,"page size",10,50) };
}
function decision(body, revision) {
  if (!["string","number"].includes(typeof body?.currentVersion)) invalid("A current version is required.");
  const currentVersion = positiveInteger(String(body?.currentVersion ?? ""), "current version");
  const remarks = text(body?.remarks, "review feedback", 10000);
  const dueDate = date(text(body?.dueDate,"revision deadline",10), "revision deadline");
  if (revision && (!remarks || !dueDate)) invalid("Revision feedback and a valid deadline are required.");
  if (revision && dueDate < require("../utils/revisionDeadline").todayInManila()) invalid("The revision deadline cannot be in the past.");
  return { currentVersion, remarks, dueDate: dueDate || null };
}
function domain(body) {
  if(typeof body?.researchDomain!=='string')invalid('Research domain must be text.');
  return text(body.researchDomain,'research domain',150);
}
module.exports = { STATUSES, filters, list, notifications, decision, domain, id: value => positiveInteger(value,"identifier") };
