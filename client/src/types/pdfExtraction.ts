export interface PdfExtractionResult {
  status: 'complete' | 'partial' | 'not_found' | 'no_text' | 'invalid_pdf';
  title: string | null;
  abstract: string | null;
  titlePage: number | null;
  abstractPage: number | null;
  titleConfidence: number;
  abstractConfidence: number;
  extractionMethod: { title: string | null; abstract: string | null };
  warnings: string[];
  authors?: string[];
  /** Present on Submit Manuscript extraction: how the returned title/abstract were formatted. */
  formatting?: { title: 'title-case' | 'unchanged' | null; abstract: 'deterministic' | 'ai-assisted' | null };
}
