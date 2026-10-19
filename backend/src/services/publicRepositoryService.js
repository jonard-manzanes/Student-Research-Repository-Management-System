const repository = require('../models/studentRepositoryModel');
const { readSnapshot } = require('../models/studentManuscriptModel');

// Explicit public projection: never return member IDs, files, or review metadata.
// The adviser is exposed by display name only (as printed on the manuscript).
function publicCard(record) {
  return {
    id: record.id, title: record.title, authors: record.authors, adviser: record.adviser?.trim() || null,
    year: record.year, department: record.department, program: record.program,
    abstract: record.abstract, keywords: record.keywords,
    ...(record.source_type === 'historical_import' ? {
      headName: record.head_name || null, verificationCode: record.verification_id,
      publicPdf: false, archiveStatus: 'Archived',
    } : {}),
    historical: record.source_type === 'historical_import',
    addedAt: record.approved_at || record.archived_at || record.imported_at || record.verified_at || null,
  };
}

async function catalog() {
  return readSnapshot(async connection => {
    const records = [];
    let page = 1;
    let result;
    do {
      result = await repository.list({ page, pageSize: 50, publicOnly: true }, connection);
      records.push(...result.items.map(publicCard));
      page++;
    } while (page <= result.pagination.totalPages);
    return records;
  });
}
module.exports = { catalog, publicCard };
