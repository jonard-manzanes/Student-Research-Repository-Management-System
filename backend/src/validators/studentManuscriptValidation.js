const STATUS_GROUPS = {
  all: [], draft: ['draft'],
  review: ['submitted', 'under_adviser_review', 'adviser_approved', 'under_department_head_review'],
  revision: ['revision_required', 'department_head_revision_required'],
  approved: ['approved'], archived: ['archived'], rejected: ['rejected'],
};
const SORTS = {
  updated: 'm.updated_at DESC, m.id DESC',
  newest: 'm.created_at DESC, m.id DESC',
  oldest: 'm.created_at ASC, m.id ASC',
  title: 'm.title ASC, m.id ASC',
};
function invalid(message) { const error = new Error(message); error.statusCode = 400; throw error; }
function positiveInteger(value, name, fallback, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined && fallback !== undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) invalid('Invalid ' + name + '.');
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number > maximum) invalid('Invalid ' + name + '.');
  return number;
}
function parseListQuery(query) {
  const search = query.search === undefined ? '' : query.search;
  if (typeof search !== 'string' || search.length > 200) invalid('Search must be at most 200 characters.');
  const status = query.status === undefined ? 'all' : query.status;
  const sort = query.sort === undefined ? 'updated' : query.sort;
  if (typeof status !== 'string' || !Object.hasOwn(STATUS_GROUPS, status)) invalid('Invalid status filter.');
  if (typeof sort !== 'string' || !Object.hasOwn(SORTS, sort)) invalid('Invalid sort order.');
  const page = positiveInteger(query.page, 'page', 1, 1000000);
  const pageSize = positiveInteger(query.pageSize, 'page size', 10, 50);
  return { search: search.trim(), status, sort, page, pageSize };
}
module.exports = { STATUS_GROUPS, SORTS, positiveInteger, parseListQuery };
