const { positiveInteger } = require('./studentManuscriptValidation');

function parseHistoryQuery(query) {
  const search = query.search === undefined ? '' : query.search;
  const decision = query.decision === undefined ? 'all' : query.decision;
  const sort = query.sort === undefined ? 'newest' : query.sort;
  if (typeof search !== 'string' || search.length > 200 || !['all', 'approved', 'revision_required'].includes(decision) || !['newest', 'oldest'].includes(sort)) {
    const error = new Error('Invalid review history filters.');
    error.statusCode = 400;
    throw error;
  }
  return { search: search.trim(), decision, sort,
    page: positiveInteger(query.page, 'page', 1, 1000000),
    pageSize: positiveInteger(query.pageSize, 'page size', 10, 50) };
}

module.exports = { parseHistoryQuery };
