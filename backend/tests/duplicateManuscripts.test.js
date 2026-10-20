const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { Readable } = require('node:stream');
const mysql = require('mysql2/promise');
const express = require('express');
const jwt = require('jsonwebtoken');
require('dotenv').config({ quiet: true });
const source = require('../src/db/database');
const { hashPdf, normalizeTitle, similarTitle } = require('../src/utils/manuscriptDuplicates');
const database = 'rrms_duplicate_test_' + randomBytes(8).toString('hex');
let admin, pool, server, base, created = false, originalId, uploads = 0, deletes = 0;
const objects = new Map();
const token = (id, role = 'student') => jwt.sign({ id, role, email: 'fixture@example.invalid' }, process.env.JWT_SECRET, { expiresIn: '10m' });
async function submit(id, { title = 'Secure attendance: monitoring system', authors = [id], pdf = '%PDF-1.7 original research', manuscriptId, acknowledge = false, draft = false } = {}) {
  const form = new FormData();
  form.append('title', title); form.append('authorIds', JSON.stringify(authors));
  if (pdf !== null) form.append('pdf', new Blob([pdf], { type: 'application/pdf' }), 'manuscript.pdf');
  if (manuscriptId) form.append('manuscriptId', String(manuscriptId));
  if (acknowledge) form.append('acknowledgePossibleDuplicate', 'true');
  const response = await fetch(base + '/api/manuscripts' + (draft ? '/drafts' : ''), { method: 'POST', headers: { Authorization: 'Bearer ' + token(id) }, body: form });
  return { status: response.status, body: await response.json() };
}
before(async () => {
  admin = await source.getConnection();
  const definitions = [];
  for (const table of ['departments','programs','users','manuscripts','manuscript_members','manuscript_versions','reviews','revision_requests','notifications','activity_logs','similarity_reports']) {
    const [rows] = await admin.query('SHOW CREATE TABLE ' + table); definitions.push(rows[0]['Create Table']);
  }
  await admin.query('CREATE DATABASE ' + database); created = true; await admin.query('USE ' + database);
  for (const definition of definitions) await admin.query(definition);
  await require('../scripts/migrateAdviserAssignments')(admin);
  await require('../scripts/migrateDuplicateManuscripts')(admin);
  await require('../scripts/migrateDuplicateManuscripts')(admin);
  await admin.query("INSERT INTO departments(id,name) VALUES (1,'Fixture Department')");
  await admin.query("INSERT INTO programs(id,department_id,name,code) VALUES (1,1,'Fixture Program','FP')");
  for (const id of [1,2,3,4,5,6,7,8,9,10]) {
    await admin.execute("INSERT INTO users(id,first_name,last_name,email,password_hash,role,is_active,department_id,program_id) VALUES (?,'Fixture',?,?,'unused',?,?,1,1)", [id,'Student '+id,id+'@example.invalid',id === 10 ? 'adviser' : 'student',id === 9 ? 0 : 1]);
  }
  for (let id=1;id<9;id++) await admin.execute('INSERT INTO student_adviser_assignments(student_id,adviser_id,assigned_by) VALUES (?,10,10)', [id]);
  pool = mysql.createPool({ host: process.env.DB_HOST, port: process.env.DB_PORT || 3306, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database, connectionLimit: 8 });
  require.cache[require.resolve('../src/db/database')].exports = pool;
  const storage = {
    uploadPdf: async (file, key) => { uploads++; objects.set(key, Buffer.from(file.buffer)); return 'https://storage.invalid/' + key; },
    deletePdf: async key => { deletes++; objects.delete(key); },
    getObjectKey: url => url.replace('https://storage.invalid/',''),
    getPdfObject: async url => ({ Body: Readable.from([objects.get(url.replace('https://storage.invalid/','')) || Buffer.from('%PDF-1.7 legacy fixture')]) }),
  };
  require.cache[require.resolve('../src/services/r2Service')] = { id: require.resolve('../src/services/r2Service'), filename: require.resolve('../src/services/r2Service'), loaded: true, exports: storage };
  process.env.JWT_SECRET = 'duplicate-fixture-secret';
  const app = express(); app.use(express.json());
  app.use('/api/manuscripts', require('../src/routes/manuscriptRoutes'));
  app.use((error, req, res, next) => res.status(error.statusCode || 500).json({ success: false, message: error.statusCode ? error.message : 'An internal server error occurred' }));
  server = app.listen(0,'127.0.0.1'); await new Promise(resolve => server.once('listening',resolve)); base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (pool) await pool.end();
  if (created && /^rrms_duplicate_test_[a-f0-9]{16}$/.test(database)) await admin.query('DROP DATABASE ' + database);
  if (admin) admin.release(); await source.end();
});

test('title normalization handles case, Unicode punctuation and whitespace without overmatching topics', () => {
  assert.equal(normalizeTitle('  SECURE Attendance—Monitoring: System! '), 'secure attendance monitoring system');
  assert(similarTitle('community solar power monitoring system','community solar power monitoring system study'));
  assert(!similarTitle('solar study','solar study review'));
});
test('Student A submits successfully with persisted byte hash and registered coauthors', async () => {
  const result = await submit(1,{authors:[1,2]}); assert.equal(result.status,201); originalId = result.body.data.manuscriptId;
  const [versions] = await pool.execute('SELECT document_sha256 FROM manuscript_versions WHERE manuscript_id=?',[originalId]);
  assert.equal(versions[0].document_sha256,hashPdf(Buffer.from('%PDF-1.7 original research')));
  assert.equal(objects.size,1);
});
test('exact PDF from another student is blocked before upload without exposing private manuscript identity', async () => {
  const before = uploads;
  const result = await submit(3,{title:'Different title for the same PDF'});
  assert.equal(result.status,409); assert.equal(result.body.code,'MANUSCRIPT_ALREADY_SUBMITTED');
  assert.equal(result.body.existingManuscriptId,undefined); assert(!JSON.stringify(result.body).includes('Secure attendance'));
  assert.match(result.body.accessMessage,/request access/); assert.equal(uploads,before);
});
test('modified PDF with normalized title and overlapping account IDs is confirmed; repeat submit cannot bypass it', async () => {
  for (const [id,authors] of [[2,[2,1]],[1,[1,2]],[3,[3,1]]]) {
    const result = await submit(id,{authors,title:'  SECURE attendance—monitoring SYSTEM! ',pdf:'%PDF-1.7 changed '+id,acknowledge:true});
    assert.equal(result.status,409); assert.equal(result.body.title,'Manuscript Already Submitted');
    assert.match(result.body.message,/matching authors/);
    assert.equal(result.body.existingManuscriptId,id === 3 ? undefined : originalId);
  }
  const [members] = await pool.execute('SELECT student_id FROM manuscript_members WHERE manuscript_id=?',[originalId]);
  assert(!members.some(member => member.student_id === 3));
});
test('different groups may confirm a possible duplicate title and submit their distinct PDF', async () => {
  const input = {authors:[3,4],pdf:'%PDF-1.7 different group research'};
  const before = uploads;
  const warning = await submit(3,input); assert.equal(warning.status,409); assert.equal(warning.body.code,'POSSIBLE_DUPLICATE_MANUSCRIPT');
  assert.equal(warning.body.title,'Possible Duplicate Manuscript');assert.equal(warning.body.existingManuscriptId,undefined);assert.equal(uploads,before);
  assert.equal((await submit(3,{...input,acknowledge:true})).status,201);
});
test('similar topics are warnings, while unrelated research by overlapping authors is allowed', async () => {
  const title='Community solar power monitoring system';
  assert.equal((await submit(5,{title,authors:[5,6],pdf:'%PDF-1.7 solar original'})).status,201);
  const possible=await submit(7,{title:title+' study',authors:[7,8],pdf:'%PDF-1.7 solar independent'});
  assert.equal(possible.body.code,'POSSIBLE_DUPLICATE_MANUSCRIPT');
  assert.equal((await submit(7,{title:title+' study',authors:[7,8],pdf:'%PDF-1.7 solar independent',acknowledge:true})).status,201);
  assert.equal((await submit(1,{title:'Independent mangrove habitat mapping',authors:[1,2],pdf:'%PDF-1.7 mangrove'})).status,201);
});
test('simultaneous group submissions create exactly one manuscript and upload', async () => {
  for (const samePdf of [true,false]) {
    const title='Concurrent watershed sensor network '+samePdf, before=uploads;
    const results=await Promise.all([submit(7,{title,authors:[7,8],pdf:'%PDF-1.7 concurrent '+samePdf}),submit(8,{title,authors:[8,7],pdf:'%PDF-1.7 concurrent '+samePdf+(samePdf?'':' modified')})]);
    assert.deepEqual(results.map(result=>result.status).sort(),[201,409]);assert.equal(uploads-before,1);
    const [rows]=await pool.execute('SELECT COUNT(*) AS count FROM manuscripts WHERE title=?',[title]);assert.equal(rows[0].count,1);
  }
});
test('saved draft PDF is checked on final submission and the rejected draft remains unchanged', async () => {
  const title='Draft duplicate promotion',pdf='%PDF-1.7 draft promotion';
  const draft=await submit(3,{title,authors:[3,4],pdf,draft:true});assert.equal(draft.status,201);
  assert.equal((await submit(4,{title,authors:[4,3],pdf})).status,201);
  const before=uploads;
  const rejected=await submit(3,{title,authors:[3,4],pdf:null,manuscriptId:draft.body.data.manuscriptId});
  assert.equal(rejected.body.code,'MANUSCRIPT_ALREADY_SUBMITTED');assert.equal(uploads,before);
  const [rows]=await pool.execute('SELECT status FROM manuscripts WHERE id=?',[draft.body.data.manuscriptId]);assert.equal(rows[0].status,'draft');
});
test('only the owner can remove an unsubmitted draft, and its PDF is deleted with it', async () => {
  const remove = (id, manuscriptId) => fetch(base + '/api/manuscripts/drafts/' + manuscriptId, { method: 'DELETE', headers: { Authorization: 'Bearer ' + token(id) } });
  const draft = await submit(5, { title: 'Removable draft fixture', authors: [5], pdf: '%PDF-1.7 removable draft', draft: true });
  assert.equal(draft.status, 201);
  const draftId = draft.body.data.manuscriptId, before = objects.size;
  assert.equal((await remove(6, draftId)).status, 404);
  assert.equal((await remove(5, originalId)).status, 404);
  assert.equal((await remove(5, 'abc')).status, 400);
  const removed = await remove(5, draftId);
  assert.equal(removed.status, 200); assert.equal((await removed.json()).success, true);
  const [rows] = await pool.execute('SELECT COUNT(*) AS count FROM manuscripts WHERE id=?', [draftId]); assert.equal(rows[0].count, 0);
  const [versions] = await pool.execute('SELECT COUNT(*) AS count FROM manuscript_versions WHERE manuscript_id=?', [draftId]); assert.equal(versions[0].count, 0);
  assert.equal(objects.size, before - 1);
  const [original] = await pool.execute('SELECT COUNT(*) AS count FROM manuscripts WHERE id=?', [originalId]); assert.equal(original[0].count, 1);
});
test('identical PDF submissions with different titles and disjoint authors still serialize safely', async () => {
  const before=uploads,pdf='%PDF-1.7 same file from separate accounts';
  const results=await Promise.all([submit(5,{title:'Independent concurrency identity alpha',authors:[5],pdf}),submit(6,{title:'Different concurrency shared beta',authors:[6],pdf})]);
  assert.deepEqual(results.map(result=>result.status).sort(),[201,409]);assert.equal(uploads-before,1);
});
test('invalid PDF bytes and inactive accounts cannot probe duplicates or upload files', async () => {
  const before=uploads;
  assert.equal((await submit(1,{pdf:'not a PDF'})).status,400);
  assert.equal((await submit(9,{pdf:'%PDF-1.7 inactive'})).status,403);
  assert.equal(uploads,before);
});
test('legitimate revision uploads remain allowed, and revised PDFs cannot be reused as a new submission', async () => {
  const [versions]=await pool.execute('SELECT id FROM manuscript_versions WHERE manuscript_id=?',[originalId]);
  await pool.execute("UPDATE manuscripts SET status='revision_required' WHERE id=?",[originalId]);
  const [request]=await pool.execute("INSERT INTO revision_requests(manuscript_id,manuscript_version_id,requested_by,reviewer_role,remarks,due_date,status) VALUES (?, ?,10,'adviser','Revise methods','2099-12-01','pending')",[originalId,versions[0].id]);
  const form=new FormData();form.append('revisionId',String(request.insertId));form.append('currentVersion','1');form.append('pdf',new Blob(['%PDF-1.7 original research'],{type:'application/pdf'}),'revision.pdf');
  const response=await fetch(base+'/api/manuscripts/'+originalId+'/revisions',{method:'POST',headers:{Authorization:'Bearer '+token(2)},body:form});
  assert.equal(response.status,201);assert.equal((await response.json()).data.current_version,2);
  const [hashes]=await pool.execute('SELECT document_sha256 FROM manuscript_versions WHERE manuscript_id=?',[originalId]);assert.equal(hashes.length,2);assert(hashes.every(row=>row.document_sha256));
  assert.equal((await submit(5,{title:'Attempt new manuscript from revision'})).body.code,'MANUSCRIPT_ALREADY_SUBMITTED');
});
test('failed database write removes uploaded PDF and rolls back manuscript and members', async () => {
  const save=require('../src/models/manuscriptModel'), original=pool.getConnection;
  const before=objects.size, beforeDeletes=deletes;
  pool.getConnection=async()=>{
    const c=await original.call(pool), execute=c.execute.bind(c);
    const proxy=new Proxy(c,{get(target,key){if(key==='execute')return async(sql,...args)=>{if(sql.startsWith('INSERT INTO manuscript_members'))throw new Error('private write failure');return execute(sql,...args);};const value=target[key];return typeof value==='function'?value.bind(target):value;}});
    return proxy;
  };
  try {const result=await submit(5,{title:'Rollback cleanup fixture',pdf:'%PDF-1.7 rollback content'});assert.equal(result.status,500);assert(!JSON.stringify(result.body).includes('private write failure'));}
  finally {pool.getConnection=original;}
  assert.equal(objects.size,before);assert.equal(deletes,beforeDeletes+1);
  const [rows]=await pool.execute("SELECT COUNT(*) AS count FROM manuscripts WHERE title='Rollback cleanup fixture'");assert.equal(rows[0].count,0);
});
test('legacy hash backfill reads stored bytes without changing PDFs', async () => {
  await pool.execute('UPDATE manuscript_versions SET document_sha256=NULL WHERE manuscript_id=?',[originalId]);
  const count=objects.size;
  await require('../scripts/backfillManuscriptHashes')(pool,require('../src/services/r2Service').getPdfObject);
  const [rows]=await pool.execute('SELECT document_sha256 FROM manuscript_versions WHERE manuscript_id=?',[originalId]);
  assert(rows.every(row=>row.document_sha256===hashPdf(Buffer.from('%PDF-1.7 original research'))));assert.equal(objects.size,count);
});
