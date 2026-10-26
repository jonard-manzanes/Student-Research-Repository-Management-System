function fail(message, statusCode = 400, data) { throw Object.assign(new Error(message), { statusCode, data }); }
function id(value) {
  if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value)) || Number(value) < 1) fail('Invalid identifier.');
  return Number(value);
}
function joinCode(value) {
  if (typeof value !== 'string' || value.length > 40) fail('Enter a valid adviser join code.');
  const code = value.trim().toUpperCase();
  if (!/^(?:[A-Z0-9]{6}|ADV-[A-F0-9]{16})$/.test(code)) fail('Enter a valid adviser join code.');
  return code;
}
function expiration(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('Use YYYY-MM-DD for the expiration date.');
  const date = new Date(value + 'T23:59:59+08:00');
  if (!Number.isFinite(date.getTime()) || new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value || date <= new Date()) fail('Choose a valid future expiration date.');
  // Store UTC consistently; expiry is inclusive through the Philippine calendar day.
  return date.toISOString().slice(0, 19).replace('T', ' ');
}
function reassignment(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Invalid assignment details.');
  const adviserId = body.adviserId === null ? null : id(body.adviserId);
  const expectedAssignmentId = body.expectedAssignmentId === null ? null : id(body.expectedAssignmentId);
  if (typeof body.reason !== 'string' || body.reason.trim().length < 5 || body.reason.length > 1000) fail('Give a reason of 5–1,000 characters.');
  if (body.reviewHandling !== undefined && body.reviewHandling !== 'retain-existing') fail('Existing manuscript reviewers must be retained.');
  if (body.acknowledgedManuscriptIds !== undefined && (!Array.isArray(body.acknowledgedManuscriptIds) || body.acknowledgedManuscriptIds.length > 500)) fail('Invalid manuscript acknowledgment.');
  return { adviserId, expectedAssignmentId, reason: body.reason.trim(), reviewHandling: body.reviewHandling,
    acknowledgedManuscriptIds: (body.acknowledgedManuscriptIds || []).map(id) };
}
module.exports = { fail, id, joinCode, expiration, reassignment };
