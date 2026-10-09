const model = require('../models/adviserHistoryModel');
const snapshot = require('../models/adviserDashboardModel');

function read(adviserId, operation) {
  return snapshot.readSnapshot(async connection => {
    await snapshot.assertActiveAdviser(adviserId, connection);
    return operation(connection);
  });
}
function list(adviserId, options) { return read(adviserId, connection => model.list(adviserId, options, connection)); }
function record(adviserId, id, file = false) {
  return read(adviserId, async connection => {
    const result = await (file ? model.pdf : model.detail)(adviserId, id, connection);
    if (!result) { const error = new Error(file ? 'Reviewed PDF unavailable under current permissions.' : 'Historical review not found.'); error.statusCode = 404; throw error; }
    return result;
  });
}
module.exports = { list, record };
