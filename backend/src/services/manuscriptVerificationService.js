const { randomUUID } = require('node:crypto');
const qrcode = require('qrcode');

function publicVerificationUrl(identifier) {
  let origin;
  try { origin = new URL(process.env.PUBLIC_APP_ORIGIN); } catch {}
  if (!origin || !['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password ||
      origin.pathname !== '/' || origin.search || origin.hash) {
    throw Object.assign(new Error('Configure PUBLIC_APP_ORIGIN as the public frontend origin before approving manuscripts.'), { statusCode: 503 });
  }
  const url = new URL('/verify', origin);
  url.searchParams.set('code', identifier);
  return url.href;
}

// Called inside final approval's transaction, after its manuscript lock and review writes.
async function generateForApprovedVersion(connection, versionId) {
  const [versions] = await connection.execute(`SELECT v.id, v.file_url, v.document_sha256 FROM manuscript_versions v
    JOIN manuscripts m ON m.id = v.manuscript_id
    WHERE v.id = ? AND v.version_number = m.current_version AND v.status = 'approved'
      AND m.status = 'approved' AND m.source_type = 'student_submission'
      AND EXISTS (SELECT 1 FROM reviews r WHERE r.manuscript_version_id = v.id
        AND r.reviewer_role = 'department_head' AND r.reviewer_id = m.department_head_id AND r.decision = 'approved')`, [versionId]);
  if (!versions.length) {
    throw Object.assign(new Error('An approved current version with Department Head approval is required for QR generation.'), { statusCode: 409 });
  }
  const [existing] = await connection.execute(
    'SELECT manuscript_version_id, verification_id, verification_url, verified_pdf_object_key FROM manuscript_verifications WHERE manuscript_version_id = ?', [versionId]);
  if (existing[0]?.verified_pdf_object_key) return existing[0];

  const identifier = existing[0]?.verification_id || randomUUID();
  const url = existing[0]?.verification_url || publicVerificationUrl(identifier);
  const svg = await qrcode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 4 });
  const pdf = await require('./approvedPdfService').create(versions[0], url, identifier);
  await connection.execute('UPDATE manuscript_versions SET document_sha256=COALESCE(document_sha256,?) WHERE id=?', [pdf.originalHash, versionId]);
  await connection.execute(`INSERT INTO manuscript_verifications
    (manuscript_version_id, verification_id, verification_url, qr_svg, verified_pdf_object_key, verified_pdf_sha256, placement)
    VALUES (?, ?, ?, ?, ?, ?, 'cover') ON DUPLICATE KEY UPDATE
    verified_pdf_object_key=VALUES(verified_pdf_object_key), verified_pdf_sha256=VALUES(verified_pdf_sha256), placement='cover'`,
    [versionId, identifier, url, svg, pdf.key, pdf.checksum]);
  return { manuscript_version_id: versionId, verification_id: identifier, verification_url: url };
}

module.exports = { generateForApprovedVersion };
