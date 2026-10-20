import { useEffect, useRef, useState } from 'react';
import { Button } from './ui';
import { requestGrammar, ignoreGrammarFinding, restoreGrammarPreference } from '../services/grammarService';
import type { GrammarResult } from '../types/grammar';
import './grammar-checker.css';

export function GrammarChecker({ token, manuscriptId, version }: { token: string | null; manuscriptId: number; version: number }) {
  const [data, setData] = useState<GrammarResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [visible, setVisible] = useState(8);
  const requested = useRef(false);
  const refresh = useRef(false);
  const requestedVersion = useRef('');
  const preferenceRequest = useRef<AbortController | null>(null);
  const [savingPreference, setSavingPreference] = useState(false);
  const [ignoredVisible, setIgnoredVisible] = useState(8);
  const [groupLimits, setGroupLimits] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController(); let current = true, timer: ReturnType<typeof setTimeout> | undefined;
    async function load(method: 'GET' | 'POST') {
      if (!current || !token) return;
      setBusy(true); setError('');
      try {
        const result = await requestGrammar(token, manuscriptId, method, controller.signal, method === 'POST' && refresh.current);
        if (!current) return;
        if (result.version !== undefined && result.version !== version) throw new Error('A newer PDF version is available. Reload the manuscript to check it.');
        setData(result);
        if (['queued', 'processing'].includes(result.status)) timer = setTimeout(() => void load('GET'), 2000);
        else { setBusy(false); requested.current = false; }
      } catch (err) {
        if (!current) return;
        setError(err instanceof Error ? err.message : 'The grammar checker is unavailable. Please try again.');
        setBusy(false); requested.current = false;
      }
    }
    const method = requested.current && requestedVersion.current === `${manuscriptId}:${version}` ? 'POST' : 'GET';
    Promise.resolve().then(() => load(method));
    return () => { current = false; controller.abort(); clearTimeout(timer); preferenceRequest.current?.abort(); };
  }, [token, manuscriptId, version, attempt]);

  const working = busy;
  async function updateIgnore(selection: { findingId: string; scope: 'term' | 'occurrence' } | { preferenceId: string }) {
    if (!token || !data || preferenceRequest.current || working) return;
    const controller = new AbortController(); preferenceRequest.current = controller;
    setSavingPreference(true); setError('');
    try {
      const result = 'preferenceId' in selection
        ? await restoreGrammarPreference(token, manuscriptId, selection.preferenceId, controller.signal)
        : data.versionId && data.contentHash
          ? await ignoreGrammarFinding(token, manuscriptId, { ...selection, versionId: data.versionId, contentHash: data.contentHash }, controller.signal)
          : null;
      if (controller.signal.aborted) return;
      if (!result || result.version !== version) throw new Error('The PDF or report changed. Reload the grammar results.');
      setData(result);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Unable to update ignored findings.');
    } finally {
      if (preferenceRequest.current === controller) preferenceRequest.current = null;
      if (!controller.signal.aborted) setSavingPreference(false);
    }
  }
  const progressMessage = !data || data.status === 'idle' || data.status === 'completed' || data.status === 'failed'
    ? 'Loading grammar check status…'
    : data.status === 'queued' ? 'Waiting for the grammar checker…'
    : data.stage === 'downloading' ? 'Loading the saved manuscript PDF…'
    : data.stage === 'opening_pdf' ? 'Opening the PDF for text extraction…'
    : data.stage === 'validating' ? `AI reviewing findings in context (${data.aiValidation?.reviewedFindings || 0} of ${data.aiValidation?.totalFindings || 0})…`
    : data.stage === 'preparing' ? `Preparing extracted paragraphs from ${data.totalPages || data.extractedPages || 0} PDF pages…`
    : data.stage === 'checking' ? `Checking text batch ${Math.min((data.completedBatches || 0) + 1, data.totalBatches || 1)} of ${data.totalBatches || 1} with LanguageTool…`
    : data.totalPages ? `Extracting PDF page ${Math.min((data.extractedPages || 0) + 1, data.totalPages)} of ${data.totalPages}…`
    : 'Loading the PDF and preparing text extraction…';
  const skipCounts = new Map<string, number>();
  const findingsById = new Map([...(data?.findings || []), ...(data?.ignoredFindings || [])].map(finding => [finding.id, finding]));
  for (const item of data?.skipped || []) skipCounts.set(item.reason, (skipCounts.get(item.reason) || 0) + 1);
  return <section className="grammar-checker" aria-label="PDF grammar checker">
    <div className="grammar-heading"><h3>Grammar checker</h3>
      <Button type="button" variant="quiet" size="sm" disabled={!token || working || savingPreference} onClick={() => {
        if (requested.current) return;
        refresh.current = data?.status === 'completed'; requestedVersion.current = `${manuscriptId}:${version}`;
        requested.current = true; setBusy(true); setVisible(8); setAttempt(value => value + 1);
      }}>{working ? 'Checking…' : data?.status === 'failed' || error ? 'Retry grammar check' : data?.status === 'completed' ? 'Recheck Grammar' : 'Check grammar'}</Button>
    </div>
    <p className="grammar-note">LanguageTool · Saved PDF version {version}. Suggestions do not alter the manuscript or determine approval.</p>
    {error && <p role="status" className="grammar-note">{error}</p>}
    {working && <p role="status" className="grammar-note">{progressMessage}</p>}
    {data?.status === 'failed' && <p role="status" className="grammar-note">{data.message} Submission and review remain available.</p>}
    {data?.status === 'completed' && <>
      <p className="grammar-counts">{data.counts?.total || 0} findings · {data.counts?.spelling || 0} spelling · {data.counts?.grammar || 0} grammar · {data.counts?.punctuation || 0} punctuation{data.counts?.style ? ` · ${data.counts.style} style` : ''}</p>
      <p className="grammar-note">Checked prose on {data.pagesChecked} of {data.totalPages} PDF pages. {data.message || 'Excluded content has not been checked.'}</p>
      {!!skipCounts.size && <details className="grammar-note"><summary>Skipped content</summary><ul>{[...skipCounts].map(([reason, count]) => <li key={reason}>{reason.replaceAll('-', ' ')}: {count} fragments</li>)}</ul></details>}
      {!!data.termGroups?.length && <details className="grammar-term-groups"><summary>Repeated spelling terms ({data.termGroups.length})</summary>
        <p className="grammar-note">Frequency does not indicate correctness. Case and spelling rules are kept separate.</p>
        <ul>{data.termGroups.map(group => <li key={group.key}>
          <strong>{group.term}</strong> · {group.count} occurrences · {group.visibleCount} visible · {group.ruleId}
          <details><summary>Review occurrences</summary><ul>{group.findingIds.slice(0, groupLimits[group.key] || 8).map(id => findingsById.get(id)).filter(f => f !== undefined).map(f => <li key={f.id}>PDF page {f.page}: {f.context} {f.ignorePreferenceIds?.length ? '(ignored)' : ''}</li>)}</ul>
            {group.count > (groupLimits[group.key] || 8) && <Button type="button" variant="quiet" size="sm" onClick={() => setGroupLimits(current => ({ ...current, [group.key]: (current[group.key] || 8) + 8 }))}>Show more occurrences</Button>}
          </details>
          {group.visibleCount > 0 && <Button type="button" variant="quiet" size="sm" disabled={savingPreference || working}
            onClick={() => void updateIgnore({ findingId: group.findingIds.find(id => data.findings.some(f => f.id === id))!, scope: 'term' })}>Ignore all occurrences of “{group.term}” in this manuscript</Button>}
        </li>)}</ul>
      </details>}
      <ol className="grammar-findings">{data.findings.slice(0, visible).map(finding => <li key={finding.id}>
        <div className="grammar-finding-meta">PDF page{finding.pages.length > 1 ? 's' : ''} {finding.pages.join(', ')} · {finding.category}</div>
        <p><strong>Original: </strong>{finding.original || finding.context}</p>
        {finding.correction !== null && <p><strong>Suggestion: </strong>{finding.correction || '(remove this text)'}</p>}
        <p>{finding.explanation}</p>
        {finding.correction === null && <p className="grammar-note">No automatic replacement; review the explanation.</p>}
        <small className="grammar-note">{finding.ruleId}{finding.severity ? ` · ${finding.severity}` : ''}</small>
        <div className="grammar-ignore-actions">
          <Button type="button" variant="quiet" size="sm" disabled={savingPreference || working} onClick={() => void updateIgnore({ findingId: finding.id, scope: 'occurrence' })}>Ignore this occurrence</Button>
          {finding.category === 'Spelling' && /\p{L}/u.test(finding.original) && !/\s/u.test(finding.original.trim()) && <Button type="button" variant="quiet" size="sm" disabled={savingPreference || working} onClick={() => void updateIgnore({ findingId: finding.id, scope: 'term' })}>Ignore all occurrences in this manuscript</Button>}
        </div>
      </li>)}</ol>
      {visible < data.findings.length && <Button type="button" variant="quiet" size="sm" onClick={() => setVisible(value => value + 8)}>Show more ({data.findings.length - visible} remaining)</Button>}
      {!!data.ignorePreferences?.length && <details className="grammar-ignored"><summary>Ignored findings ({data.ignoredFindings?.length || 0})</summary>
        <p className="grammar-note">Term choices apply to this manuscript across versions with the same case and spelling rule. Individual occurrences apply only to this PDF version. Nothing has been corrected automatically.</p>
        <ul>{data.ignorePreferences.slice(0, ignoredVisible).map(preference => <li key={preference.id}>
          “{preference.term}” · {preference.ruleId} · {preference.scope === 'term' ? 'all occurrences' : 'one occurrence'}
          <Button type="button" variant="quiet" size="sm" disabled={savingPreference || working} onClick={() => void updateIgnore({ preferenceId: preference.id })}>{preference.scope === 'term' ? 'Restore all occurrences' : 'Restore this occurrence'}</Button>
        </li>)}</ul>
        <ol className="grammar-findings">{data.ignoredFindings?.slice(0, ignoredVisible).map(finding => <li key={finding.id}>
          <div className="grammar-finding-meta">PDF page {finding.page} · {finding.category} · {finding.ruleId}</div>
          <p><strong>Original: </strong>{finding.original || finding.context}</p>
          {finding.correction !== null && <p><strong>Suggestion: </strong>{finding.correction || '(remove this text)'}</p>}
          <p>{finding.explanation}</p>
        </li>)}</ol>
        {ignoredVisible < Math.max(data.ignoredFindings?.length || 0, data.ignorePreferences.length) && <Button type="button" variant="quiet" size="sm" onClick={() => setIgnoredVisible(value => value + 8)}>Show more ignored findings</Button>}
      </details>}
    </>}
  </section>;
}
