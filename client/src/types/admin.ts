import type { ManuscriptStatus } from "./studentManuscript";
import type { UserRole } from "./User";

// Shapes used by the Administrator pages. They currently describe the
// fictional records in src/data/mock/admin and can be backed by API data later.

export interface AdminDepartment {
  id: string;
  code: string;
  name: string;
}

export interface AdminProgram {
  id: string;
  code: string;
  name: string;
  departmentId: string;
}

export type AdminAccountStatus = "Active" | "Inactive";

export interface AdminUser {
  accountStatus?: "pending" | "approved" | "rejected";
  rejectionReason?: string | null;
  id: string;
  firstName: string;
  middleInitial?: string | null;
  lastName: string;
  email: string;
  role: UserRole;
  departmentId: string | null;
  programId: string | null;
  status: AdminAccountStatus;
  createdAt: string;
  lastSeenAt?: string | null;
}

export type AdminManuscriptStatus = Extract<ManuscriptStatus,
  "submitted" | "under_adviser_review" | "revision_required" | "under_department_head_review" | "approved" | "archived">;

export type AdminRepositoryStatus = "Not yet published" | "Published" | "Pending archival" | "Archived";
export type AdminQrStatus = "Valid" | "Superseded" | "Not generated" | "Pending generation" | "Generation failed";

export interface AdminManuscriptVersion {
  version: number;
  submittedAt: string;
  note: string;
}

export interface AdminApproval {
  stage: "Adviser" | "Department Head";
  reviewer: string;
  decision: "Approved" | "Revision requested";
  date: string;
}

export interface AdminManuscript {
  id: string;
  title: string;
  authors: string[];
  /** Student accounts linked to the manuscript; imported legacy records have none. */
  authorIds: string[];
  adviserId: string | null;
  adviserName: string;
  departmentId: string;
  programId: string;
  academicYear: string;
  status: AdminManuscriptStatus;
  submittedAt: string;
  abstract: string;
  keywords: string[];
  versions: AdminManuscriptVersion[];
  approvals: AdminApproval[];
  repositoryStatus: AdminRepositoryStatus;
  qrStatus: AdminQrStatus;
  /** Fictional demo identifier, never a real verification credential. */
  qrId: string | null;
  imported: boolean;
}

export type AdminIntegrityStatus = "Verified" | "Pending" | "Failed";

export interface AdminPreservationRecord {
  id: string;
  manuscriptId: string;
  fileName: string;
  fileSizeMb: number;
  archivedAt: string | null;
  integrityStatus: AdminIntegrityStatus;
  lastVerifiedAt: string | null;
}

export type AdminBackupStatus = "Completed" | "Failed" | "In Progress";

export interface AdminBackup {
  id: string;
  startedAt: string;
  type: "Full" | "Incremental";
  fileCount: number;
  sizeMb: number;
  status: AdminBackupStatus;
}

export type AdminLogResult = "Success" | "Failed" | "Warning";

export interface AdminActivityLog {
  id: string;
  timestamp: string;
  userId: string | null;
  userName: string;
  role: UserRole | "system";
  action: string;
  targetType: "User" | "Manuscript" | "Backup" | "Settings";
  targetId: string | null;
  targetLabel: string;
  result: AdminLogResult;
  details: string;
}

export type AdminAlertKind = "integrity" | "archival" | "qr" | "backup";

export interface AdminAlert {
  id: string;
  kind: AdminAlertKind;
  severity: "error" | "warning";
  title: string;
  detail: string;
  date: string;
}

export interface AdminSettings {
  general: { repositoryName: string; institution: string; campus: string; contactEmail: string };
  manuscript: {
    allowedFileType: string; maxUploadMb: number; maxAuthors: number; maxKeywords: number;
    abstractWordLimit: number; similarityThreshold: number; revisionWindowDays: number;
  };
  security: {
    sessionTimeoutMinutes: number; requireAdminActivation: boolean;
    maxLoginAttempts: number; passwordMinLength: number;
  };
  preservation: {
    backupFrequency: "Daily" | "Weekly" | "Monthly"; fullBackupDay: string;
    integrityIntervalDays: number; retentionYears: number; backupRetentionDays: number;
  };
}

export interface AdminRolePermission {
  role: UserRole;
  summary: string;
}

export interface AdminMockState {
  departments: AdminDepartment[];
  programs: AdminProgram[];
  users: AdminUser[];
  manuscripts: AdminManuscript[];
  preservation: AdminPreservationRecord[];
  backups: AdminBackup[];
  logs: AdminActivityLog[];
  settings: AdminSettings;
  rolePermissions: AdminRolePermission[];
}
