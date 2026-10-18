import { useEffect, useRef, useState } from 'react';
import { Button } from './ui';
import { requestSimilarity } from '../services/similarityService';
import type { SimilarityResult } from '../types/similarity';
import './similarity-report.css';
const date = (value?: string | null) => value && !Number.isNaN(new Date(value).getTime())
  ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Not yet analyzed';
export function SimilarityReport({ token, manuscriptId, version, summaryOnly = false }: {
  token: string | null; manuscriptId: number; version: number; summaryOnly?: boolean;
}) {
  const key = JSON.stringify([token, manuscriptId, version]);
  const [saved, setSaved] = useState<{ key: string; data: SimilarityResult } | null>(null);
  const data = saved?.key === key ? saved.data : null;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const requested = useRef('');
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController(); let active = true, timer: ReturnType<typeof setTimeout> | undefined;
    const method = requested.current === key && !summaryOnly ? 'POST' : 'GET'; requested.current = '';
    async function load(method: 'GET' | 'POST') {
      if (!token || !active) return;
      setBusy(true); setError('');
      try {
        const result = await requestSimilarity(token, manuscriptId, version, method, controller.signal);
        if (!active) return;
        if (result.version !== version) throw new Error('A newer manuscript version is available. Reload its details.');
        setSaved({ key, data: result });
        if (['pending', 'processing'].includes(result.status) && !result.needsAnalysis) timer = setTimeout(() => void load('GET'), 2500);
        else setBusy(false);
      } catch (failure) {
        if (active) { setBusy(false); setError(failure instanceof Error ? failure.message : 'Unable to load internal similarity results.'); }
      }
    }
    void Promise.resolve().then(() => load(method));
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [token, manuscriptId, version, key, attempt, summaryOnly]);
  return <section className="internal-similarity" aria-label="Internal Repository Similarity">
    <div className="similarity-heading"><h3>Internal Repository Similarity</h3>
      {!summaryOnly && <Button size="sm" variant="quiet" disabled={!token || busy} onClick={() => {
        if (requested.current) return;
        requested.current = key; setAttempt(value => value + 1);
      }}>{busy ? 'Analyzing…' : data?.status === 'completed' ? 'Reanalyze' : data?.status === 'failed' ? 'Retry analysis' : 'Run analysis'}</Button>}
    </div>
    <p className="similarity-note">Internal repository comparison only. Similarity is not proof of plagiarism and does not determine approval.</p>
    {error && <p role="status" className="similarity-note">{error} <Button size="sm" variant="quiet" onClick={() => setAttempt(value => value + 1)}>Reload report</Button></p>}
    {!data && !error && <p role="status" className="similarity-note">Loading saved similarity report…</p>}
    {data && <>
      <dl className="similarity-summary">
        <div><dt>Internal similarity</dt><dd>{data.overallSimilarity == null ? '—' : `${data.overallSimilarity.toFixed(2)}%`}</dd></div>
        <div><dt>Manuscripts compared</dt><dd>{data.comparedManuscripts ?? '—'}</dd></div>
        <div><dt>Matched sources</dt><dd>{data.matchedSources ?? '—'}</dd></div>
        <div><dt>Analysis status</dt><dd>{data.needsAnalysis ? 'Not yet queued' : data.status}</dd></div>
      </dl>
      {data.status === 'completed' && <p className="similarity-note">{data.matchedPassages ?? 0} matched passages · {date(data.analyzedAt)}. Overall similarity measures eligible words covered by matching passages, counting overlap once.</p>}
      {data.needsAnalysis && <p className="similarity-note">No saved analysis exists for this PDF version.{summaryOnly ? ' Your adviser can request an analysis.' : ' Run analysis to compare it with eligible internal research.'}</p>}
      {['pending', 'processing'].includes(data.status) && !data.needsAnalysis && <p role="status" className="similarity-note">{data.status === 'pending' ? 'Queued for background analysis.' : 'Comparing research text in the background.'} Submission and review remain available.</p>}
      {data.status === 'failed' && <p role="status" className="similarity-note">{data.error || 'Analysis failed. Please retry or contact an administrator.'}</p>}
      {data.outdated && <p className="similarity-note">The comparison corpus has changed. These saved results may be outdated.{!summaryOnly && ' Use Reanalyze to refresh them.'}</p>}
      {!!data.skippedDocuments && <p className="similarity-note">{data.skippedDocuments} comparison documents were unreadable or contained no eligible prose. The report does not cover those documents.</p>}
      {data.candidateLimitReached && <p className="similarity-note">Passage matching covered the {data.passageCandidates} highest-ranked documents. Lower-ranked sources may contain additional matches.</p>}
      {!summaryOnly && data.restrictedMatches && <p className="similarity-note">Some matching source details are unavailable under your current access permissions.</p>}
      {!summaryOnly && data.status === 'completed' && !data.matchedSources && <p className="similarity-note">No matching passages were detected in the readable comparison manuscripts.</p>}
      {!summaryOnly && data.sources?.map(source => <article className="similarity-source" key={`${source.manuscriptId}:${source.versionId}`}>
        <div className="similarity-heading"><h4>{source.title}</h4><strong>{source.documentSimilarity.toFixed(2)}% document similarity</strong></div>
        <p className="similarity-note">{source.authors.join(', ') || 'Authors not recorded'}</p>
        <p className="similarity-note">{[source.department, source.program, source.researchYear].filter(Boolean).join(' · ') || 'Academic metadata not recorded'}</p>
        <details><summary>View Matches ({source.matchCount})</summary>
          {source.passages.map((passage, index) => <div className="similarity-passage" key={index}>
            <p className="similarity-note">{passage.similarity}% normalized text match · {passage.matchedWords} words · Reference #{source.manuscriptId}</p>
            <div className="similarity-excerpts"><div><h5>Current PDF · page {passage.currentPages.join(', ') || 'unavailable'}</h5><blockquote><mark>{passage.currentText}</mark></blockquote></div>
              <div><h5>Matching PDF · page {passage.sourcePages.join(', ') || 'unavailable'}</h5><blockquote><mark>{passage.sourceText}</mark></blockquote></div></div>
            {passage.excerptTruncated && <p className="similarity-note">Excerpt shortened; the full detected span is included in the coverage calculation.</p>}
          </div>)}
          {source.passagesTruncated && <p className="similarity-note">Showing the first {source.passages.length} passages. All detected passages contribute to the summary.</p>}
        </details>
      </article>)}
    </>}
  </section>;
}
