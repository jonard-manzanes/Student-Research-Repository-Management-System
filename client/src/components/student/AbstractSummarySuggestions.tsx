import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../ui';
import { suggestManuscriptAbstract } from '../../services/manuscriptService';
import type { AbstractSuggestionResult, ManuscriptSuggestionInput } from '../../types/manuscript';

type Props = ManuscriptSuggestionInput & {
  token: string | null;
  disabled: boolean;
  children: ReactNode;
  onApply: (summary: string) => void;
  onNotice: (notice: { kind: 'success' | 'error'; message: string }) => void;
};

export function AbstractSummarySuggestions({ token, disabled, children, onApply, onNotice, ...input }: Props) {
  const [suggestion, setSuggestion] = useState<AbstractSuggestionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function generate() {
    if (!token || disabled || request.current || (!input.pdf && !input.manuscriptId)) return;
    const controller = new AbortController(); request.current = controller;
    setLoading(true); setSuggestion(null); setConfirmReplace(false);
    try {
      const result = await suggestManuscriptAbstract(input, token, controller.signal);
      if (controller.signal.aborted) return;
      setSuggestion(result);
      onNotice({ kind: 'success', message: 'Summary suggested. Review it before using it as your abstract.' });
    } catch (error) {
      if (!controller.signal.aborted) onNotice({ kind: 'error', message: error instanceof Error ? error.message : 'Unable to suggest a summary.' });
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  function apply() {
    if (!suggestion || disabled) return;
    onApply(suggestion.summary);
    setSuggestion(null); setConfirmReplace(false);
    onNotice({ kind: 'success', message: 'Summary applied. Edit the abstract as needed, then save your manuscript.' });
  }

  function useSummary() {
    if (input.abstract?.trim()) setConfirmReplace(true);
    else apply();
  }

  function dismiss() {
    setSuggestion(null); setConfirmReplace(false);
  }

  return <div className="abstract-summary-assistance">
    <div className="submit-label-row ai-suggestion-label-row flex items-center justify-between">
      <label htmlFor="manuscript-abstract">Abstract <span className="optional-mark">Optional</span></label>
    <Button type="button" size="sm" variant="secondary" className="ai-suggestion-button" disabled={disabled || loading || !token || (!input.pdf && !input.manuscriptId)} onClick={() => void generate()}>
      {loading ? 'Suggesting summary…' : 'Suggest Summary'}
    </Button>
    </div>
    {children}
    {loading && <span className="submit-field-hint" role="status">Reading manuscript content and generating a summary…</span>}
    {suggestion && <section className="abstract-summary-preview" aria-label="AI-assisted abstract summary suggestion">
      <p className="submit-field-hint">AI-Assisted Summary · Suggested text; review for accuracy.</p>
      {suggestion.incomplete && <p className="submit-field-hint">Based on incomplete content. Only information supported by the available text is included.</p>}
      <p className="abstract-summary-text">{suggestion.summary}</p>
      <div className="abstract-summary-actions">
        <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={useSummary}>Use Summary</Button>
        <Button type="button" size="sm" variant="quiet" disabled={disabled} onClick={dismiss}>Dismiss</Button>
      </div>
      {confirmReplace && <div className="abstract-summary-confirmation" role="group" aria-label="Confirm abstract replacement">
        <p className="submit-field-hint">Replace your existing abstract with this summary? Your current text will be replaced.</p>
        <div className="abstract-summary-actions">
          <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={apply}>Replace Abstract</Button>
          <Button type="button" size="sm" variant="quiet" disabled={disabled} onClick={() => setConfirmReplace(false)}>Keep Current Abstract</Button>
        </div>
      </div>}
    </section>}
  </div>;
}
