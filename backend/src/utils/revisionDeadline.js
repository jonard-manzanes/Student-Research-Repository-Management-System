const DEADLINE_PASSED = "The revision deadline has passed. Please contact your reviewer to request an extension.";

function todayInManila(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function isExpired(dueDate, now = new Date()) {
  return Boolean(dueDate && (!validDate(dueDate) || dueDate < todayInManila(now)));
}
module.exports = { DEADLINE_PASSED, todayInManila, validDate, isExpired };
