import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui';
import { suggestManuscriptKeywords } from '../../services/manuscriptService';
import type { KeywordSuggestionInput } from '../../types/manuscript';

type Props = KeywordSuggestionInput & {
  token: string | null; keywords: string[]; disabled: boolean;
  onApply: (keywords: string[]) => void;
  onNotice: (notice: { kind: 'success' | 'error'; message: string }) => void;
};
export function KeywordSuggestions({ token, keywords, disabled, onApply, onNotice, ...input }: Props) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function generate() {
    if (!token || request.current) return;
    const controller = new AbortController(); request.current = controller;
    setLoading(true); setSuggestions([]);
    try {
      const result = await suggestManuscriptKeywords(input, token, controller.signal);
      if (controller.signal.aborted) return;
      setSuggestions(result.keywords);
      onNotice({ kind: 'success', message: 'Keywords suggested. Choose individual keywords or apply all, then save your manuscript.' });
    } catch (error) {
      if (!controller.signal.aborted) onNotice({ kind: 'error', message: error instanceof Error ? error.message : 'Unable to suggest keywords.' });
    } finally { request.current = null; if (!controller.signal.aborted) setLoading(false); }
  }
  const applied = (word: string) => keywords.some(value => value.toLowerCase() === word.toLowerCase());
  return <div className="keyword-suggestions" aria-busy={loading}>
    <Button type="button" size="sm" variant="quiet" disabled={disabled || loading || !token || (!input.pdf && !input.manuscriptId)} onClick={() => void generate()}>{loading ? 'Suggesting…' : 'Suggest Keywords'}</Button>
    {suggestions.length > 0 && <>
      <span className="submit-field-hint">AI-Suggested Keywords · Review before applying.</span>
      <div className="keyword-suggestion-chips" aria-label="AI-suggested keywords">
        {suggestions.map(word => <button type="button" key={word} aria-pressed={applied(word)} disabled={disabled || applied(word)} onClick={() => onApply([word])}>{word}</button>)}
      </div>
      <Button type="button" size="sm" variant="quiet" disabled={disabled || suggestions.every(applied)} onClick={() => onApply(suggestions)}>Apply all</Button>
    </>}
  </div>;
}
