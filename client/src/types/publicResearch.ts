export type PublicVerificationStatus = "Verified" | "Revoked";

export interface PublicResearchRecord {
  id: string;
  title: string;
  authors: string[];
  department: string;
  program: string;
  year: number | null;
  category?: string;
  keywords: string[];
  abstract: string;
  adviser?: string;
  headName?: string | null;
  publicPdf?: boolean;
  archiveStatus?: 'Archived';
  /** Repository identifier printed beside the manuscript QR code. */
  verificationCode?: string;
  verificationStatus?: PublicVerificationStatus;
  verifiedAt?: string;
  /** Date the approved record was added to the public repository. */
  addedAt: string;
  /** Imported from the campus archive; the original authors need no accounts. */
  historical: boolean;
  status?: "Public" | "Restricted";
}

export type PublicResearchSort = "newest" | "oldest" | "title" | "recent";

export interface PublicResearchQuery {
  q?: string;
  title?: string;
  author?: string;
  keywords?: string;
  topic?: string;
  department?: string;
  program?: string;
  year?: string;
  yearFrom?: string;
  yearTo?: string;
  sort?: PublicResearchSort;
}

export interface PublicDepartmentCollection {
  name: string;
  count: number;
}
