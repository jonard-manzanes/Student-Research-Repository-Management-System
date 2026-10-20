export interface GrammarFinding {
  ignorePreferenceIds?: string[];
  id: string;
  original: string;
  sourceText: string;
  context: string;
  correction: string | null;
  replacements: string[];
  explanation: string;
  ruleId: string;
  category: string;
  severity: string | null;
  page: number;
  pages: number[];
  locations: { page: number; x: number; y: number; width: number; height: number; sourceStart: number; sourceEnd: number; fontName: string; fontSize: number }[];
}
export interface GrammarResult {
  grammarScore?: number | null;
  analyzedAt?: string;
  ignoredFindings?: GrammarFinding[];
  ignorePreferences?: { id: string; scope: 'term' | 'occurrence'; term: string; ruleId: string; versionId: number | null }[];
  termGroups?: { key: string; term: string; ruleId: string; count: number; visibleCount: number; ignoredCount: number; findingIds: string[] }[];
  rawCounts?: GrammarResult['counts'];
  stage?: 'queued' | 'downloading' | 'opening_pdf' | 'extracting' | 'preparing' | 'checking' | 'validating' | 'completed' | 'failed';
  aiValidation?: { status: 'processing' | 'completed' | 'unavailable' | 'disabled' | 'not_needed'; totalFindings: number; reviewedFindings: number; removedCount: number };
  status: 'idle' | 'queued' | 'processing' | 'completed' | 'failed';
  versionId?: number;
  version?: number;
  contentHash?: string;
  languageToolVersion?: string | null;
  findings: GrammarFinding[];
  counts?: { total: number; spelling: number; grammar: number; punctuation: number; style: number };
  extractedPages?: number;
  totalPages?: number | null;
  pagesChecked?: number;
  completedBatches?: number;
  totalBatches?: number | null;
  message?: string | null;
  skipped?: { page?: number; reason: string; confidence: number; text: string }[];
}

export type GrammarIgnoreInput = { findingId: string; scope: 'term' | 'occurrence'; versionId: number; contentHash: string };
