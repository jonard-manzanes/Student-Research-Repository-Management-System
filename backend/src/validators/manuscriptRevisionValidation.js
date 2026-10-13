function invalid(message) {
  const error = new Error(message);
  error.statusCode = 400;
  throw error;
}
function positiveInteger(value) {
  const number = Number(value);
  if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(number) || number < 1) invalid("Invalid manuscript or revision identifier.");
  return number;
}
function validate(req) {
  const manuscriptId = positiveInteger(req.params.id);
  const revisionId = positiveInteger(req.body?.revisionId);
  const currentVersion = positiveInteger(req.body?.currentVersion);
  const response = req.body?.response === undefined ? "" : req.body.response;
  if (typeof response !== "string" || response.length > 10000) invalid("Response must be text of at most 10,000 characters.");
  const file = req.file;
  if (!file) invalid("Please select a revised PDF manuscript.");
  if (!file.originalname.toLowerCase().endsWith(".pdf") || file.originalname.length > 255 ||
      !Buffer.isBuffer(file.buffer) || file.buffer.subarray(0, 5).toString() !== "%PDF-") {
    invalid("Please upload a valid PDF file.");
  }
  if (!file.size || file.size > 50 * 1024 * 1024) invalid("The PDF must be 50 MB or smaller.");
  return { manuscriptId, revisionId, currentVersion, response: response.trim() };
}
module.exports = { validate };
