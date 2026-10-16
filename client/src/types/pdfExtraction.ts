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
}
