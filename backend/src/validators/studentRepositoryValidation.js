const { positiveInteger } = require('./studentManuscriptValidation');
function invalid(message) { const error = new Error(message); error.statusCode = 400; throw error; }
function text(value, name, max = 200) {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > max) invalid('Invalid ' + name + '.');
  return value.trim();
}
function list(query) {
  const search = text(query.search, 'search');
  const program = text(query.program, 'program');
  const department = text(query.department, 'department');
  const domain = text(query.domain, 'research domain');
  const access = text(query.access, 'access');
  if (domain) invalid('Research domain is not recorded separately.');
  if (access && access !== 'Institutional') invalid('Only institutional repository access is available.');
  const year = query.year ? positiveInteger(query.year, 'research year', undefined, 9999) : null;
  if (year && year < 1900) invalid('Invalid research year.');
  return { search, program, department, year, access,
    page: positiveInteger(query.page, 'page', 1, 1000000), pageSize: positiveInteger(query.pageSize, 'page size', 20, 50) };
}
module.exports = { list, id: value => positiveInteger(value, 'manuscript ID') };
