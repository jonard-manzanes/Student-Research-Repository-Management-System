import type { PublicResearchRecord } from "./publicResearch";

// Reuse repository fields while allowing sparse listing metadata.
export type StudentResearchRecord = Pick<PublicResearchRecord, "id" | "title" | "status"> &
  { [Key in "authors" | "department" | "program" | "year" | "keywords" | "abstract"]?: PublicResearchRecord[Key] | null } & {
    domain?: string | null;
  };

export type StudentResearchFilters = {
  program: string;
  department: string;
  year: string;
  domain: string;
  access: string;
};
