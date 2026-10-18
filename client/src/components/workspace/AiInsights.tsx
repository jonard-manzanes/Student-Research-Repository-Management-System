import type { ReactNode } from 'react';
import { GrammarChecker } from '../GrammarChecker';
import { AdviserAbstractSummary, type SummarizeAbstract } from './AdviserAbstractSummary';
import { getPreliminaryThemes } from '../../utils/researchThemes';

type Props = {
  token: string | null;
  manuscriptId: number;
  version: number;
  abstract: string | null;
  keywords: string | null;
  summarize?: SummarizeAbstract;
};

function Info({ label, children }: { label: string; children: ReactNode }) {
  return <div className="review-info"><span>{label}</span><div>{children}</div></div>;
}

/** AI insights and grammar check for the current manuscript version, shared by adviser and head reviews. */
export function AiInsights({ token, manuscriptId, version, abstract, keywords, summarize }: Props) {
  const suggestedKeywords = keywords?.split(',').map(keyword => keyword.trim()).filter(Boolean) || [];
  const themes = getPreliminaryThemes({ keywords, abstract });
  return <div className="review-insights-section">
    <h2>AI insights</h2>
    <p className="review-muted">Preliminary text-based information only; these insights do not determine manuscript approval.</p>
    <Info label="Abstract summary"><AdviserAbstractSummary key={`${manuscriptId}:${version}:${abstract}`} token={token} manuscriptId={manuscriptId} abstract={abstract} summarize={summarize} /></Info>
    <Info label="Suggested keywords">{suggestedKeywords.length ? suggestedKeywords.join(', ') : 'No keywords available to suggest.'}</Info>
    <Info label="Research themes">{themes.length ? themes.join(', ') : 'Not enough abstract text to identify themes.'}</Info>
    {/* Keyed by version so a new upload never shows another version's cached grammar results. */}
    <GrammarChecker key={`grammar:${manuscriptId}:${version}`} token={token} manuscriptId={manuscriptId} version={version} />
  </div>;
}
