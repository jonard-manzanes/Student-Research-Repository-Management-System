import { useEffect, useState } from 'react';
import { Button } from '../ui';
import { summarizeAdviserAbstract } from '../../services/adviserReviewService';

export type SummarizeAbstract = (token: string, manuscriptId: number, signal?: AbortSignal) => Promise<{ summary: string }>;
type Props = { token: string | null; manuscriptId: number; abstract: string | null; summarize?: SummarizeAbstract };

// summarize must be a stable (module-level) function; it defaults to the adviser endpoint.
export function AdviserAbstractSummary({ token, manuscriptId, abstract, summarize = summarizeAdviserAbstract }: Props) {
  const [summary, setSummary] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!token || !abstract?.trim()) return;
    const controller = new AbortController();
    let current = true;
    Promise.resolve().then(async () => {
      if (!current) return;
      setLoading(true); setError(''); setSummary('');
      try {
        const result = await summarize(token, manuscriptId, controller.signal);
        if (current) setSummary(result.summary);
      } catch (err) {
        if (current) setError(err instanceof Error ? err.message : 'The AI abstract summary is unavailable.');
      } finally { if (current) setLoading(false); }
    });
    return () => { current = false; controller.abort(); };
  }, [token, manuscriptId, abstract, attempt, summarize]);

  if (!abstract?.trim()) return <span className="review-muted">No abstract was provided.</span>;
  if (!token) return <span className="review-muted">Sign in to view the AI abstract summary.</span>;
  if (loading) return <span className="review-muted" role="status">Generating AI summary of the abstract…</span>;
  if (error) return <div><p className="review-muted" role="status">{error}</p>
    <Button type="button" variant="quiet" size="sm" onClick={() => setAttempt(value => value + 1)}>Retry summary</Button></div>;
  return <div><p>{summary}</p><small className="review-muted">AI-generated summary of the original abstract. Review for accuracy.</small></div>;
}
