export interface SimilarityPassage {
  currentText: string; sourceText: string; currentPages: number[]; sourcePages: number[];
  matchedWords: number; similarity: number; excerptTruncated: boolean;
}
export interface SimilaritySource {
  manuscriptId: number; versionId: number; title: string; authors: string[];
  department: string | null; program: string | null; researchYear: number | null;
  documentSimilarity: number; matchCount: number; passagesTruncated: boolean; passages: SimilarityPassage[];
}
export interface SimilarityResult {
  id?: number; versionId: number; version: number; status: 'pending' | 'processing' | 'completed' | 'failed';
  overallSimilarity?: number | null; comparedManuscripts?: number; matchedSources?: number; matchedPassages?: number;
  analyzedAt?: string | null; error?: string | null; outdated?: boolean; needsAnalysis?: boolean;
  restrictedMatches?: boolean; candidateLimitReached?: boolean; passageCandidates?: number;
  skippedDocuments?: number; duplicateDocuments?: number; sources?: SimilaritySource[];
}
