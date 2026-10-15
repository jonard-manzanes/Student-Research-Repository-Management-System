require('dotenv').config({ quiet: true });
const { createHash } = require('node:crypto');
const db = require('../src/db/database');
const { getPdfObject } = require('../src/services/r2Service');

async function backfill(connection = db, load = getPdfObject) {
  const [rows] = await connection.execute('SELECT id,file_url FROM manuscript_versions WHERE document_sha256 IS NULL ORDER BY id');
  let failed = 0;
  for (const row of rows) {
    try {
      const object = await load(row.file_url);
      if (!object.Body) throw new Error('PDF unavailable');
      const hash = createHash('sha256');
      for await (const chunk of object.Body) hash.update(chunk);
      await connection.execute('UPDATE manuscript_versions SET document_sha256=? WHERE id=? AND document_sha256 IS NULL', [hash.digest('hex'), row.id]);
    } catch (error) { failed++; console.error(`Could not hash manuscript version ${row.id}:`, error.code || 'PDF unavailable'); }
  }
  if (failed) throw new Error(`${failed} existing manuscript PDFs could not be hashed. Restore storage access and rerun the backfill.`);
  return rows.length;
}
if (require.main === module) backfill().then(count => console.log(`Hashed ${count} existing manuscript versions without changing PDFs.`))
  .catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => db.end());
module.exports = backfill;
