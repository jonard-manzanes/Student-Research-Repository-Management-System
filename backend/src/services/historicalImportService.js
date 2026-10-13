const { randomUUID } = require('node:crypto');
const model = require('../models/historicalImportModel');
const validation = require('../validators/historicalImportValidation');
const storage = require('./r2Service');
const db = require('../db/database');
const safeName = name => name.replace(/[\\/\u0000-\u001f]/g, '_').slice(-255);
function historical(record) { if (record.source_type !== 'historical_import') validation.fail('Only historical imports can use this action.', 409); }
async function create(adminId, body) {
  const input = validation.metadata(body);
  return model.transaction(adminId, async connection => {
    await model.checkProgram(connection, input);
    const [result] = await connection.execute("INSERT INTO manuscripts(title,abstract,keywords,source_type,status) VALUES(?,?,?,'historical_import','draft')", [input.title, input.abstract, JSON.stringify(input.keywords)]);
    const id = result.insertId;
    await connection.execute(`INSERT INTO historical_imports(manuscript_id,authors,adviser_name,head_name,research_year,department_id,program_id,
      source_information,approval_evidence,publication_authorized,access_level,imported_by,original_metadata,duplicate_key)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [id, JSON.stringify(input.authors), input.adviserName, input.headName || null, input.researchYear,
      input.departmentId, input.programId, input.sourceInformation, input.approvalEvidence || null, input.publicationAuthorized,
      input.accessLevel, adminId, JSON.stringify(input), validation.duplicateKey(input)]);
    await model.audit(connection, adminId, id, 'historical_import_created', input);
    return model.detail(connection, id);
  });
}
async function correct(adminId, id, body) {
  const input = validation.metadata(body);
  const reason = validation.text(body.correctionReason, 'Correction reason', 1000);
  const revision = validation.id(body.metadataRevision);
  return model.transaction(adminId, async connection => {
    const before = await model.detail(connection, id, true); historical(before);
    if (before.metadata_revision !== revision) validation.fail('This record changed. Reload before correcting it.', 409);
    await model.checkProgram(connection, input);
    await connection.execute("UPDATE manuscripts SET title=?,abstract=?,keywords=?,status='pending_verification' WHERE id=?", [input.title, input.abstract, JSON.stringify(input.keywords), id]);
    await connection.execute(`UPDATE historical_imports SET authors=?,adviser_name=?,head_name=?,research_year=?,department_id=?,program_id=?,
      source_information=?,approval_evidence=?,publication_authorized=?,access_level=?,duplicate_key=?,metadata_revision=metadata_revision+1,
      verification_status='pending',verified_by=NULL,verified_at=NULL,published_at=NULL,verification_id=NULL,qr_svg=NULL,verification_notes=NULL WHERE manuscript_id=?`,
    [JSON.stringify(input.authors), input.adviserName, input.headName || null, input.researchYear, input.departmentId, input.programId,
      input.sourceInformation, input.approvalEvidence || null, input.publicationAuthorized, input.accessLevel, validation.duplicateKey(input), id]);
    await model.audit(connection, adminId, id, 'historical_metadata_corrected', { reason, before, after: input, previousVerificationId: before.verification_id });
    return model.detail(connection, id);
  });
}
async function upload(adminId, id, file, evidence = false) {
  // Authorization/resource check precedes PDF parsing and storage writes.
  await model.transaction(adminId, async connection => { historical(await model.detail(connection, id)); });
  const hash = await validation.pdf(file);
  const key = `historical/${id}/${evidence ? 'evidence' : 'original'}/${randomUUID()}.pdf`;
  let uploaded = false;
  try {
    return await model.transaction(adminId, async connection => {
      const record = await model.detail(connection, id, true); historical(record);
      if (record.verification_status === 'verified') validation.fail('Correct metadata and reverify before adding evidence.', 409);
      const [versions] = await connection.execute('SELECT id FROM manuscript_versions WHERE manuscript_id=?', [id]);
      if ((!evidence && versions.length) || (evidence && record.evidence_file_name)) validation.fail('The original uploaded document is immutable.', 409);
      if (!evidence) {
        const [duplicates] = await connection.execute('SELECT manuscript_id FROM historical_imports WHERE document_sha256=?', [hash]);
        if (duplicates.length) validation.fail('This original PDF has already been imported.', 409);
      }
      const url = await storage.uploadPdf(file, key); uploaded = true;
      if (evidence) await connection.execute('UPDATE historical_imports SET evidence_file_name=?,evidence_file_url=? WHERE manuscript_id=?', [safeName(file.originalname), url, id]);
      else {
        await connection.execute("INSERT INTO manuscript_versions(manuscript_id,version_number,file_name,file_url,uploaded_by,status,change_summary) VALUES(?,1,?,?,?,'submitted','Original historical document; no academic review implied')", [id, safeName(file.originalname), url, adminId]);
        await connection.execute('UPDATE historical_imports SET document_sha256=? WHERE manuscript_id=?', [hash, id]);
      }
      await connection.execute("UPDATE manuscripts SET status='pending_verification' WHERE id=?", [id]);
      await model.audit(connection, adminId, id, evidence ? 'historical_evidence_uploaded' : 'historical_document_uploaded', { fileName: safeName(file.originalname), sha256: hash });
      return model.detail(connection, id);
    });
  } catch (error) {
    if (uploaded) { try { await storage.deletePdf(key); } catch (cleanupError) { console.error('Historical upload cleanup failed:', cleanupError.code || 'storage error'); } }
    throw error;
  }
}
function verificationRequirements(record, hasDocument, body) {
  if (!hasDocument || !record.source_information || (!record.approval_evidence && !record.evidence_file_name) || !record.publication_authorized || body.provenanceConfirmed !== true || body.permissionConfirmed !== true) validation.fail('Keep pending verification until the PDF, approval evidence, provenance and publication permission are confirmed.', 409);
  return validation.text(body.notes, 'Verification notes', 10000);
}
async function verify(adminId, id, body) {
  const revision = validation.id(body.metadataRevision);
  return model.transaction(adminId, async connection => {
    const record = await model.detail(connection, id, true); historical(record);
    if (record.metadata_revision !== revision || record.verification_status === 'verified') validation.fail('This record changed or is already verified. Reload it.', 409);
    const [versions] = await connection.execute('SELECT id FROM manuscript_versions WHERE manuscript_id=? AND version_number=1', [id]);
    const notes = verificationRequirements(record, versions.length > 0, body);
    const verificationId = randomUUID();
    const origin = process.env.PUBLIC_APP_ORIGIN;
    if (!origin || !/^https?:\/\//.test(origin)) validation.fail('Configure PUBLIC_APP_ORIGIN before generating repository QR codes.', 503);
    const url = new URL('/verify', origin); url.searchParams.set('code', verificationId);
    const svg = await require('qrcode').toString(url.href, { type: 'svg', errorCorrectionLevel: 'M', margin: 4 });
    await connection.execute(`UPDATE historical_imports SET verification_status='verified',verified_by=?,verified_at=NOW(),verification_notes=?,
      published_at=NOW(),verification_id=?,qr_svg=? WHERE manuscript_id=?`, [adminId, notes, verificationId, svg, id]);
    await connection.execute("UPDATE manuscripts SET status='repository_verified' WHERE id=?", [id]);
    await model.audit(connection, adminId, id, 'historical_provenance_verified', { notes, verificationId, revision });
    await model.audit(connection, adminId, id, 'historical_repository_published', { accessLevel: record.access_level, verificationId });
    return model.detail(connection, id);
  });
}
async function publicVerification(code) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(code)) validation.fail('Verification record not found.', 404);
  const [rows] = await db.execute(`SELECT m.title,h.research_year,h.verification_id,h.verified_at,h.access_level
    FROM historical_imports h JOIN manuscripts m ON m.id=h.manuscript_id WHERE h.verification_id=? AND h.verification_status='verified'
    AND h.publication_authorized=1 AND h.published_at IS NOT NULL AND m.status='repository_verified'`, [code]);
  if (!rows[0]) validation.fail('Verification record not found.', 404);
  return { ...rows[0], source_type: 'historical_import', verification_scope: 'Repository provenance and publication permission; not academic approval.' };
}
async function publicRecords() {
  const [rows] = await db.execute(`SELECT m.id,m.title,m.abstract,m.keywords,h.authors,h.adviser_name,h.research_year AS year,
    d.name AS department,p.name AS program,h.verification_id AS verificationCode,'Historical research' AS category
    FROM historical_imports h JOIN manuscripts m ON m.id=h.manuscript_id JOIN departments d ON d.id=h.department_id JOIN programs p ON p.id=h.program_id
    WHERE h.verification_status='verified' AND h.publication_authorized=1 AND h.published_at IS NOT NULL AND m.status='repository_verified' AND h.access_level='public_metadata'`);
  return rows.map(row => ({ ...row, id: `historical-${row.id}`, authors: model.parseList(row.authors), keywords: model.parseList(row.keywords), source_type: 'historical_import', access: 'Restricted', pages: null }));
}
module.exports = { create, correct, upload, verify, verificationRequirements, publicVerification, publicRecords };
