const { createHash } = require('node:crypto');
const { failure } = require('./pdfTextService');
// NFC normalizes equivalent Unicode spelling without case folding technical names.
const normalizeTerm = text => text.normalize('NFC').replace(/\s+/gu, ' ').trim();
const spellingTerm = finding => finding.category === 'Spelling' && finding.original.length <= 255 && /\p{L}/u.test(finding.original) && !/\s/u.test(finding.original.trim());
const termKey = finding => JSON.stringify([normalizeTerm(finding.original), finding.ruleId]);
function matches(preference, finding, report) {
  if (preference.scope === 'term') return spellingTerm(finding) && preference.term === normalizeTerm(finding.original) && preference.ruleId === finding.ruleId;
  return preference.versionId === report.versionId && preference.contentHash === report.contentHash && preference.findingId === finding.id && preference.ruleId === finding.ruleId;
}
function preferenceFor(report, findingId, scope, versionId, contentHash) {
  if (!['term', 'occurrence'].includes(scope)) throw failure('Choose a valid ignore scope.', 400);
  if (report.status !== 'completed' || report.versionId !== versionId || report.contentHash !== contentHash) throw failure('The PDF or grammar report changed. Reload the results before ignoring a finding.', 409);
  const finding = report.findings.find(f => f.id === findingId);
  if (!finding) throw failure('Grammar finding not found in this report.', 404);
  if (scope === 'term' && !spellingTerm(finding)) throw failure('Ignore all is available only for an individual spelling term and its spelling rule.', 400);
  const preference = { scope, term: normalizeTerm(finding.original).slice(0, 255), ruleId: finding.ruleId,
    versionId: scope === 'term' ? null : report.versionId, contentHash: scope === 'term' ? null : report.contentHash,
    findingId: scope === 'term' ? null : finding.id };
  preference.id = createHash('sha256').update(JSON.stringify([report.manuscriptId, ...Object.values(preference)])).digest('hex');
  return preference;
}
function applyPreferences(report, preferences) {
  const visible = [], ignored = [], groups = new Map();
  const termPreferences = new Map(), occurrencePreferences = new Map();
  for (const preference of preferences) {
    const target = preference.scope === 'term' ? termPreferences : occurrencePreferences;
    if (preference.scope !== 'term' && (preference.versionId !== report.versionId || preference.contentHash !== report.contentHash)) continue;
    const key = preference.scope === 'term' ? JSON.stringify([preference.term, preference.ruleId]) : preference.findingId;
    if (!target.has(key)) target.set(key, []); target.get(key).push(preference);
  }
  for (const finding of report.findings) {
    const applied = [...(spellingTerm(finding) ? termPreferences.get(termKey(finding)) || [] : []), ...(occurrencePreferences.get(finding.id) || [])].filter(p => matches(p, finding, report));
    if (applied.length) ignored.push({ ...finding, ignorePreferenceIds: applied.map(p => p.id) });
    else visible.push(finding);
    if (spellingTerm(finding)) {
      const key = termKey(finding);
      if (!groups.has(key)) groups.set(key, { key, term: normalizeTerm(finding.original), ruleId: finding.ruleId, count: 0, visibleCount: 0, ignoredCount: 0, findingIds: [] });
      const group = groups.get(key); group.count++; group.findingIds.push(finding.id);
      if (applied.length) group.ignoredCount++; else group.visibleCount++;
    }
  }
  const counts = { total: visible.length, spelling: 0, grammar: 0, punctuation: 0, style: 0 };
  for (const finding of visible) { const category = finding.category.toLowerCase(); if (category in counts) counts[category]++; }
  return { ...report, findings: visible, ignoredFindings: ignored, counts, rawCounts: report.counts,
    termGroups: [...groups.values()].filter(g => g.count > 1),
    ignorePreferences: preferences.filter(p => p.scope === 'term' || p.versionId === report.versionId && p.contentHash === report.contentHash) };
}
module.exports = { normalizeTerm, spellingTerm, matches, preferenceFor, applyPreferences };
