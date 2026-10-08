export interface PublicResearchRecord {
  id: string;
  title: string;
  authors: string[];
  department: string;
  program: string;
  year: number;
  category: string;
  keywords: string[];
  abstract: string;
  adviser: string;
  pages: number;
  verificationCode: string;
  status: "Public" | "Restricted";
}
