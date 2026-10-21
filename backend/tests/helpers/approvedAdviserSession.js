// HTTP tests that stub the business layer also supply the stored adviser state.
// The database-backed head workspace suite exercises the real token approval guard.
module.exports = function approvedAdviserSession(test) {
  const users = require('../../src/models/userModel');
  const original = users.findSafeById;
  test.before(() => { users.findSafeById = async id => ({ id, role: 'adviser', is_active: 1, account_status: 'approved' }); });
  test.after(() => { users.findSafeById = original; });
};
