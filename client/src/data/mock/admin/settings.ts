import type { AdminRolePermission, AdminSettings } from "../../../types/admin";

// Sample configuration values shown in System Settings; they do not reflect live server settings.
export const mockSettings: AdminSettings = {
  general: {
    repositoryName: "EVSU Research Repository",
    institution: "Eastern Visayas State University",
    campus: "Ormoc Campus",
    contactEmail: "repository@demo.evsu.edu.ph",
  },
  manuscript: {
    allowedFileType: "PDF", maxUploadMb: 100, maxAuthors: 5, maxKeywords: 8,
    abstractWordLimit: 300, similarityThreshold: 25, revisionWindowDays: 14,
  },
  security: { sessionTimeoutMinutes: 30, requireAdminActivation: true, maxLoginAttempts: 5, passwordMinLength: 8 },
  preservation: { backupFrequency: "Daily", fullBackupDay: "Sunday", integrityIntervalDays: 7, retentionYears: 10, backupRetentionDays: 90 },
};

export const mockRolePermissions: AdminRolePermission[] = [
  { role: "student", summary: "Submit and resubmit manuscripts, request an adviser, browse the repository." },
  { role: "adviser", summary: "Review advisee manuscripts, request revisions, approve for department review." },
  { role: "department_head", summary: "Final manuscript approval, department analytics, adviser assignments." },
  { role: "administrator", summary: "Manage accounts, repository records, preservation, and system settings." },
];
