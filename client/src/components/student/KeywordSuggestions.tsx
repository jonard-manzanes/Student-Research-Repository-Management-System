import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../ui';
import { suggestManuscriptKeywords } from '../../services/manuscriptService';
import type { KeywordSuggestionInput } from '../../types/manuscript';
import { dismissNotification, showNotification } from '../../services/notificationService';

type Props = KeywordSuggestionInput & {
  token: string | null; keywords: string[]; disabled: boolean;
  children?: ReactNode;
  suggest?: typeof suggestManuscriptKeywords;
  autoApply?: boolean;
  inputId?: string;
  required?: boolean;
  onApply: (keywords: string[]) => void;
  onNotice: (notice: { kind: 'success' | 'error'; message: string }) => void;
};
export function KeywordSuggestions({ token, keywords, disabled, children, onApply, onNotice, suggest = suggestManuscriptKeywords, autoApply = false, inputId = 'keyword-input', required = false, ...input }: Props) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | null>(null);
  const generatedContext = useRef('');
  const loadingNotification = useRef<number | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function generate() {
    if (!token || request.current) return;
    const controller = new AbortController(); request.current = controller;
    setLoading(true); setSuggestions([]);
    loadingNotification.current = showNotification('info', 'Generating keywords with AI…', undefined, 0);
    try {
      const result = await suggest(input, token, controller.signal);
      if (controller.signal.aborted) return;
      setSuggestions(result.keywords);
      if (loadingNotification.current !== null) dismissNotification(loadingNotification.current);
      loadingNotification.current = null;
      showNotification('success', `Generated ${result.keywords.length} keywords.`);
      onNotice({ kind: 'success', message: 'Keywords suggested. Choose individual keywords or apply all, then save your manuscript.' });
    } catch (error) {
      if (loadingNotification.current !== null) dismissNotification(loadingNotification.current);
      loadingNotification.current = null;
      if (!controller.signal.aborted) onNotice({ kind: 'error', message: error instanceof Error ? error.message : 'Unable to suggest keywords.' });
    } finally { request.current = null; if (!controller.signal.aborted) setLoading(false); }
  }
  const applied = (word: string) => keywords.some(value => value.toLowerCase() === word.toLowerCase());
  useEffect(() => {
    if (!autoApply || !token || disabled || keywords.length > 0 || (!input.title.trim() && !input.abstract?.trim()) || (!input.pdf && !input.manuscriptId)) return;
    const context = `${input.title.trim()}|${input.abstract?.trim() || ''}|${input.pdf?.name || ''}|${input.pdf?.size || ''}|${input.pdf?.lastModified || ''}|${input.manuscriptId || ''}`;
    if (generatedContext.current === context) return;
    generatedContext.current = context;
    const timeout = window.setTimeout(async () => {
      if (request.current) return;
      const controller = new AbortController();
      request.current = controller;
      setLoading(true);
      loadingNotification.current = showNotification('info', 'Generating keywords with AI…', undefined, 0);
      try {
        const result = await suggest(input, token, controller.signal);
        if (!controller.signal.aborted && result.keywords.length) {
          onApply(result.keywords);
          showNotification('success', `Generated ${result.keywords.length} keywords.`);
        }
      } catch (error) {
        if (!controller.signal.aborted) onNotice({ kind: 'error', message: error instanceof Error ? error.message : 'Unable to generate keywords.' });
      } finally {
        request.current = null;
        if (loadingNotification.current !== null) dismissNotification(loadingNotification.current);
        loadingNotification.current = null;
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 900);
    return () => window.clearTimeout(timeout);
  }, [autoApply, token, disabled, keywords.length, input.title, input.abstract, input.pdf, input.manuscriptId, suggest, onApply, onNotice]);
  return <div className="keyword-suggestions" aria-busy={loading}>
    <div className="submit-label-row ai-suggestion-label-row flex items-center justify-between">
      <label htmlFor={inputId}>Keywords{required && <span className="required-mark"> *</span>}</label>
      {!autoApply && <Button type="button" size="sm" variant="secondary" className="ai-suggestion-button" disabled={disabled || loading || !token || (!input.pdf && !input.manuscriptId)} onClick={() => void generate()}>{loading ? 'Suggesting…' : 'Suggest Keywords'}</Button>}
      {autoApply && loading && <span className="submit-field-hint">Generating keywords…</span>}
    </div>
    {children}
    {suggestions.length > 0 && <>
      <span className="submit-field-hint keyword-suggestion-note">AI-Suggested Keywords · Review before applying.</span>
      <div className="keyword-suggestion-chips" aria-label="AI-suggested keywords">
        {suggestions.map(word => <button type="button" key={word} aria-pressed={applied(word)} disabled={disabled || applied(word)} onClick={() => onApply([word])}>{word}</button>)}
        <Button type="button" size="sm" variant="quiet" className="keyword-apply-all" disabled={disabled || suggestions.every(applied)} onClick={() => onApply(suggestions)}>Apply all</Button>
      </div>
    </>}
  </div>;
}
