export type ManuscriptSuggestionInput = { title: string; abstract?: string; manuscriptId?: number; pdf?: File };
export type KeywordSuggestionInput = ManuscriptSuggestionInput;
export type KeywordSuggestionResult = { keywords: string[] };
export type AbstractSuggestionResult = { summary: string; incomplete: boolean };

export type ManuscriptSubmissionInput = {
  acknowledgePossibleDuplicate?: boolean;
  title: string;
  abstract?: string;
  keywords?: string[];
  authorIds?: number[];
  authors?: Array<{ name: string; userId?: number }>;
  programId?: number;
  departmentId?: number;
  adviserId?: number;
  manuscriptId?: number;
  pdf?: File;
};

export type DuplicateSubmissionFeedback = {
  code: 'MANUSCRIPT_ALREADY_SUBMITTED' | 'POSSIBLE_DUPLICATE_MANUSCRIPT';
  title: string;
  message: string;
  accessMessage?: string;
  existingManuscriptId?: number;
};

export type StudentOption = {
  id: number;
  first_name: string;
  middle_initial?: string | null;
  last_name: string;
};

export type DepartmentOption = {
  id: number;
  name: string;
};

export type ProgramOption = {
  id: number;
  department_id: number;
  name: string;
  code: string;
};

export type AdviserOption = StudentOption & {
  department_id: number | null;
  program_id: number | null;
};

export type SubmissionOptions = {
  student: {
    id: number;
    program_id: number | null;
    department_id: number | null;
  };
  students: StudentOption[];
  departments: DepartmentOption[];
  programs: ProgramOption[];
  advisers: AdviserOption[];
  adviserAssignment: import('./adviserAssignment').StudentAdviserStatus;
};

export type ManuscriptSubmissionResponse = {
  success: boolean;
  message: string;
  data?: {
    manuscriptId?: number;
    fileName?: string;
    fileUrl?: string;
  };
};
