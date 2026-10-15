const model = require('../models/publicVerificationModel');
const { readSnapshot } = require('../models/studentManuscriptModel');
const historical = require('./historicalImportService');

async function verify(code) {
  if (typeof code !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(code)) {
    throw Object.assign(new Error('Verification record not found.'), { statusCode: 404 });
  }
  const record = await readSnapshot(connection => model.studentVerification(code.toLowerCase(), connection));
  return record || historical.publicVerification(code.toLowerCase());
}

module.exports = { verify };
