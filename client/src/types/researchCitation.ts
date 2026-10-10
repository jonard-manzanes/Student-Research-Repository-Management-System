import type { StudentRepositoryRecord } from "./studentRepository";

// Citation inputs are separate from the API contract: optional source fields must be verified.
export type ResearchCitationMetadata = {
  title: string | null;
  authors: Pick<StudentRepositoryRecord["members"][number], "id" | "first_name" | "last_name">[];
  year?: number | null;
  manuscriptType?: string | null;
  institution?: string | null;
  availability: "unpublished" | "institutional" | "public_repository" | "unknown";
  repositoryName?: string | null;
  repositoryUrl?: string | null;
};
export type ResearchCitation = {
  text: string;
  beforeTitle: string;
  title: string;
  afterTitle: string;
  notes: string[];
  permanentUrl: string | null;
};
