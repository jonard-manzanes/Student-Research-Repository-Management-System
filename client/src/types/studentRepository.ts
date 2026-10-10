import type { StudentResearchFilters, StudentResearchRecord } from "./studentResearch";
export type StudentRepositoryRecord = StudentResearchRecord & {
  manuscript_status: "approved" | "archived";
  current_version: number;
  adviser: string | null;
  file_name: string | null;
  version_created_at: string | null;
  approved_at: string | null;
  archived_at: string | null;
  members: { id: number; first_name: string; last_name: string; is_lead: number }[];
};
export type StudentRepositoryQuery = StudentResearchFilters & { search: string; page: number; pageSize: number };
export type StudentRepositoryList = {
  items: StudentRepositoryRecord[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  filters: Record<keyof StudentResearchFilters, string[]>;
};
