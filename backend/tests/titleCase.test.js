const { test } = require('node:test');
const assert = require('node:assert/strict');
const { toTitleCase } = require('../src/utils/titleCase');
const caseOf = title => toTitleCase(title).text;

test('all-uppercase titles become academic Title Case with minor words lowercase', () => {
  assert.equal(caseOf('SMART STUDENT RESEARCH REPOSITORY MANAGEMENT SYSTEM WITH DIGITAL PRESERVATION AND QR VERIFICATION'),
    'Smart Student Research Repository Management System with Digital Preservation and QR Verification');
  assert.equal(caseOf('DEVELOPMENT OF AN LSTM MODEL FOR PHASE II OF THE STUDY'), 'Development of an LSTM Model for Phase II of the Study');
});
test('lowercase titles capitalize first, last and subtitle words', () => {
  assert.equal(caseOf('what students are looking for'), 'What Students Are Looking For');
  assert.equal(caseOf('a study of the system: an evaluation of its use'), 'A Study of the System: An Evaluation of Its Use');
  assert.equal(caseOf('autoaudit - a tool for audits'), 'AutoAudit - A Tool for Audits');
});
test('dictionary terms are matched case-insensitively and restored to canonical spelling', () => {
  assert.equal(caseOf('MEDIREMIND: AN IOT-BASED SYSTEM FOR THE EVSU BSIT PROGRAM'), 'MediRemind: An IoT-Based System for the EVSU BSIT Program');
  assert.equal(caseOf('classsync and autoaudit using javascript, typescript, mysql, firebase and github'),
    'ClassSync and AutoAudit Using JavaScript, TypeScript, MySQL, Firebase and GitHub');
  assert.equal(caseOf('A MOBILE APP BUILT WITH REACT NATIVE AND NODE.JS FOR AI, PDF, API, HTML AND CSS'),
    'A Mobile App Built with React Native and Node.js for AI, PDF, API, HTML and CSS');
});
test('intentional mixed case, acronyms and alphanumeric terms are preserved', () => {
  assert.equal(caseOf('ClassSync: An Attendance System Using JavaScript and MySQL'), 'ClassSync: An Attendance System Using JavaScript and MySQL');
  assert.equal(caseOf('A SmartHome UI/UX STUDY ON 5G NETWORKS'), 'A SmartHome UI/UX Study on 5G Networks');
  assert.equal(caseOf('An eLearning Platform for the XYZ Cooperative'), 'An eLearning Platform for the XYZ Cooperative');
});
test('acronyms that are common words are only kept when written in uppercase', () => {
  assert.equal(caseOf('MANAGING IT ASSETS'), 'Managing IT Assets');
  assert.equal(caseOf('making it work'), 'Making It Work');
});
test('only letter case changes: words, spacing and punctuation are preserved', () => {
  for (const title of ["STUDENTS' PERCEPTION OF E-LEARNING (PDF) TOOLS: A CASE STUDY IN EVSU—ORMOC", 'THE  “SMART”  CAMPUS?  A REVIEW']) {
    const { text } = toTitleCase(title);
    assert.equal(text.toLowerCase(), title.toLowerCase());
  }
  assert.equal(caseOf("STUDENTS' PERCEPTION OF E-LEARNING (PDF) TOOLS: A CASE STUDY IN EVSU—ORMOC"),
    "Students' Perception of E-Learning (PDF) Tools: A Case Study in EVSU—Ormoc");
  assert.deepEqual(toTitleCase(''), { text: '', changed: false });
  assert.deepEqual(toTitleCase('An Already Formatted Title'), { text: 'An Already Formatted Title', changed: false });
});
