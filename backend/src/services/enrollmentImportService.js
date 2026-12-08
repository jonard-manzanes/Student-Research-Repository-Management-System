const ExcelJS = require('exceljs');
const { Readable } = require('node:stream');
const { validateEmail } = require('../utils/emailValidation');
const { normalizeEmail } = require('./enrollmentEligibilityService');
const headers = ['First Name', 'Middle Name', 'Last Name', 'Institutional Email Address'];
function fail(message) { throw Object.assign(new Error(message), { statusCode: 400 }); }
function validateRecords(input) {
  if (!Array.isArray(input) || !input.length || input.length > 5000) fail('Supply between 1 and 5000 students.');
  const seen = new Set(), errors = [], records = [];
  input.forEach((row, i) => {
    const record = {};
    for (const key of ['first_name', 'middle_name', 'last_name', 'email']) {
      if (row?.[key] != null && typeof row[key] !== 'string') errors.push({ row: i + 2, message: key + ' must be text.' });
      record[key] = typeof row?.[key] === 'string' ? row[key].trim() : '';
    }
    record.email = normalizeEmail(record.email);
    if (!record.first_name || !record.last_name || [record.first_name,record.middle_name,record.last_name].some(n => n.length > 100)) errors.push({ row: i + 2, message: 'First and last names are required; names must be at most 100 characters.' });
    const error = validateEmail(record.email);
    if (error || !/^[\x20-\x7E]+$/.test(record.email)) errors.push({ row: i + 2, message: error || 'Email must contain ASCII characters.' });
    if (seen.has(record.email)) errors.push({ row: i + 2, message: 'Duplicate email: ' + record.email });
    seen.add(record.email);
    records.push(record);
  });
  return { records, errors, total: records.length };
}
async function preview(file) {
  if (!file || !/\.(xlsx|csv)$/i.test(file.originalname)) fail('Upload an Excel (.xlsx) or CSV file.');
  const workbook = new ExcelJS.Workbook();
  let sheet;
  try {
    if (/\.csv$/i.test(file.originalname)) sheet = await workbook.csv.read(Readable.from(file.buffer));
    else {
      // Reject compressed workbooks with excessive declared uncompressed content before parsing.
      let expanded = 0;
      for (let i = 0; i + 46 <= file.buffer.length; i++) if (file.buffer.readUInt32LE(i) === 0x02014b50) expanded += file.buffer.readUInt32LE(i + 24);
      if (expanded > 25 * 1024 * 1024) fail('Workbook is too large when expanded.');
      await workbook.xlsx.load(file.buffer); sheet = workbook.worksheets[0];
    }
  } catch (error) { if (error.statusCode) throw error; fail('The uploaded file could not be read.'); }
  const cells = sheet?.getRow(1).values.slice(1).map(v => String(v || '').replace(/^\uFEFF/, '').trim());
  if (!cells || cells.length !== 4 || cells.some((v,i) => v !== headers[i])) fail('Use the template with exactly these columns: ' + headers.join(', ') + '.');
  if (sheet.rowCount > 5001) fail('Maximum 5000 students per import.');
  const records = [];
  sheet.eachRow((row,i) => {
    if (i === 1) return;
    if (row.cellCount > 4) fail('Unexpected extra columns at row ' + i + '.');
    const values = [1,2,3,4].map(n => {
      const value = row.getCell(n).value;
      // Excel automatically creates mailto links when users type email addresses.
      // Read the visible address only when its target agrees; never follow links.
      if (n === 4 && value && typeof value === 'object' && typeof value.text === 'string'
        && typeof value.hyperlink === 'string' && !value.formula && !value.sharedFormula
        && normalizeEmail(value.hyperlink) === 'mailto:' + normalizeEmail(value.text)) return value.text;
      if (value && typeof value === 'object') fail('Formulas, rich text, and links other than matching email links are not accepted at row ' + i + '.');
      return value == null ? '' : String(value);
    });
    if (values.some(Boolean)) records.push(Object.fromEntries(['first_name','middle_name','last_name','email'].map((k,j) => [k,values[j]])));
  });
  return validateRecords(records);
}
async function template() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Enrolled fourth-year students');
  sheet.addRow(headers); sheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((column,i) => { column.width = i === 3 ? 42 : 24; });
  return workbook.xlsx.writeBuffer();
}
module.exports = { preview, template, validateRecords };
