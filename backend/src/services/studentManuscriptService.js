const model = require('../models/studentManuscriptModel');
const revisionModel = require('../models/manuscriptRevisionModel');
const { isExpired } = require('../utils/revisionDeadline');
const { STATUS_GROUPS } = require('../validators/studentManuscriptValidation');
function permissions(manuscript, studentId) {
  return { canEditDraft: Number(manuscript.student_id) === Number(studentId) && manuscript.status === 'draft' };
}
function withPermissions(manuscript, studentId) { return { ...manuscript, permissions: permissions(manuscript, studentId) }; }
function summarize(rows) {
  const counts = Object.fromEntries(rows.map(row => [row.status, Number(row.count)]));
  const sum = statuses => statuses.reduce((total, status) => total + (counts[status] || 0), 0);
  const total = rows.reduce((count, row) => count + Number(row.count), 0);
  return { total, submitted: total - (counts.draft || 0), drafts: counts.draft || 0,
    pendingReviews: sum(STATUS_GROUPS.review), requiringRevision: sum(STATUS_GROUPS.revision),
    approved: counts.approved || 0, archived: counts.archived || 0, rejected: counts.rejected || 0 };
}
async function list(studentId, options) {
  return model.readSnapshot(async connection => {
    await model.assertActiveStudent(studentId, connection);
    const result = await model.list(studentId, options, connection);
    return { ...result, items: result.items.map(row => withPermissions(row, studentId)) };
  });
}
async function dashboard(studentId) {
  return model.readSnapshot(async connection => {
    await model.assertActiveStudent(studentId, connection);
    const summary = summarize(await model.statusCounts(studentId, connection));
    const requiredActions = (await model.actions(studentId, connection)).map(row => withPermissions(row, studentId));
    const recent = await model.list(studentId, { search: '', status: 'all', sort: 'updated', page: 1, pageSize: 5 }, connection);
    const updates = await model.recentUpdates(studentId, connection);
    return { summary, requiredActions, recentManuscripts: recent.items.map(row => withPermissions(row, studentId)), updates };
  });
}
async function detail(studentId, manuscriptId) {
  return model.readSnapshot(async connection => {
    await model.assertActiveStudent(studentId, connection);
    const manuscript = await model.detail(studentId, manuscriptId, connection, { storedMemberOrder: true });
    if (!manuscript) { const error = new Error('Manuscript not found.'); error.statusCode = 404; throw error; }
    const revisionContext = await revisionModel.context(studentId, manuscriptId, connection);
    return { ...withPermissions(manuscript, studentId), permissions: { ...permissions(manuscript, studentId), canResubmit: Boolean(revisionContext?.revision && !isExpired(revisionContext.revision.due_date)), revisionRequestId: revisionContext?.revision?.id ?? null } };
  });
}
async function verification(studentId, manuscriptId) {
  return model.readSnapshot(async connection => {
    await model.assertActiveStudent(studentId, connection);
    const record = await model.verification(studentId, manuscriptId, connection);
    if (!record) throw Object.assign(new Error('QR code is not available for this manuscript version.'), { statusCode: 404 });
    return record;
  });
}
module.exports = { list, dashboard, detail, summarize, permissions, verification };
