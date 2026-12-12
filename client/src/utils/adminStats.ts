import type { AdminAlert, AdminManuscript, AdminManuscriptStatus, AdminMockState } from "../types/admin";
import type { UserRole } from "../types/User";
import { manuscriptStatusTone } from "./studentManuscript";

// Every Administrator figure is derived from the records here, never stored separately.

export const adminRoleLabels: Record<UserRole | "system", string> = {
  student: "Student", adviser: "Adviser", department_head: "Department Head", administrator: "Administrator", library_staff: "Library Staff", system: "System",
};

export const adminManuscriptStatusLabels: Record<AdminManuscriptStatus, string> = {
  submitted: "Submitted", under_adviser_review: "Under Adviser Review", revision_required: "For Revision",
  under_department_head_review: "Under Department Head Review", approved: "Approved", archived: "Archived",
};
export const adminManuscriptStatuses = Object.keys(adminManuscriptStatusLabels) as AdminManuscriptStatus[];
export const adminManuscriptTone = (status: AdminManuscriptStatus) => manuscriptStatusTone(status);

/** Maps the many status vocabularies to the four existing badge tones. */
export function adminTone(status: string): "approved" | "in-review" | "needs-attention" | "draft" {
  if (["Active", "Verified", "Completed", "Valid", "Published", "Success", "Archived"].includes(status)) return "approved";
  if (["Pending", "In Progress", "Pending archival", "Pending generation", "Warning"].includes(status)) return "in-review";
  if (["Failed", "Generation failed", "Inactive"].includes(status)) return "needs-attention";
  return "draft";
}

export const isApproved = (manuscript: AdminManuscript) => manuscript.status === "approved" || manuscript.status === "archived";

export function lookupNames(state: Pick<AdminMockState, "departments" | "programs">) {
  const departments = new Map(state.departments.map(item => [item.id, item]));
  const programs = new Map(state.programs.map(item => [item.id, item]));
  return {
    department: (id: string | null) => (id && departments.get(id)?.name) || "—",
    departmentCode: (id: string | null) => (id && departments.get(id)?.code) || "—",
    program: (id: string | null) => (id && programs.get(id)?.name) || "—",
    programCode: (id: string | null) => (id && programs.get(id)?.code) || "—",
  };
}

export function buildAdminAlerts(state: AdminMockState): AdminAlert[] {
  const titleOf = new Map(state.manuscripts.map(item => [item.id, item.title]));
  const alerts: AdminAlert[] = [];
  state.preservation.filter(record => record.integrityStatus === "Failed").forEach(record => alerts.push({
    id: "alert-integrity-" + record.id, kind: "integrity", severity: "error", title: "File integrity check failed",
    detail: `${record.fileName} — ${titleOf.get(record.manuscriptId) ?? "Unknown manuscript"}`, date: record.lastVerifiedAt ?? "",
  }));
  state.manuscripts.filter(item => item.qrStatus === "Generation failed").forEach(item => alerts.push({
    id: "alert-qr-" + item.id, kind: "qr", severity: "error", title: "QR generation failed", detail: item.title, date: item.approvals.at(-1)?.date ?? item.submittedAt,
  }));
  state.backups.filter(backup => backup.status === "Failed").forEach(backup => alerts.push({
    id: "alert-backup-" + backup.id, kind: "backup", severity: "warning", title: `${backup.type} backup failed`,
    detail: "The scheduled backup did not complete and is awaiting retry.", date: backup.startedAt,
  }));
  const pendingArchival = state.manuscripts.filter(item => item.repositoryStatus === "Pending archival");
  pendingArchival.forEach(item => alerts.push({
    id: "alert-archival-" + item.id, kind: "archival", severity: "warning", title: "Archival operation pending", detail: item.title,
    date: state.preservation.find(record => record.manuscriptId === item.id)?.lastVerifiedAt ?? item.submittedAt,
  }));
  return alerts.sort((a, b) => Number(a.severity === "warning") - Number(b.severity === "warning") || b.date.localeCompare(a.date));
}

export function dashboardStats(state: AdminMockState) {
  const approved = state.manuscripts.filter(isApproved).length;
  return {
    totalUsers: state.users.length,
    activeUsers: state.users.filter(user => user.status === "Active").length,
    totalManuscripts: state.manuscripts.length,
    approved,
    inWorkflow: state.manuscripts.length - approved,
    pendingIssues: buildAdminAlerts(state).length,
  };
}

const countBy = <T,>(items: T[], key: (item: T) => string) =>
  items.reduce((counts, item) => counts.set(key(item), (counts.get(key(item)) ?? 0) + 1), new Map<string, number>());

export function manuscriptsByDepartment(state: AdminMockState) {
  const counts = countBy(state.manuscripts, item => item.departmentId);
  return state.departments.map(department => ({ label: department.name.replace("Department of ", ""), count: counts.get(department.id) ?? 0 }));
}

export function submissionsByYear(state: AdminMockState) {
  const counts = countBy(state.manuscripts, item => item.academicYear);
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, count]) => ({ label: "AY " + label, count }));
}

export function preservationStats(state: AdminMockState) {
  const counts = countBy(state.preservation, record => record.integrityStatus);
  const latestBackup = state.backups.filter(backup => backup.status === "Completed").sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null;
  return {
    archived: state.manuscripts.filter(item => item.repositoryStatus === "Archived").length,
    storageMb: state.preservation.reduce((total, record) => total + record.fileSizeMb, 0),
    verified: counts.get("Verified") ?? 0,
    pending: counts.get("Pending") ?? 0,
    failed: counts.get("Failed") ?? 0,
    total: state.preservation.length,
    latestBackup,
  };
}

const dateFormat = new Intl.DateTimeFormat("en-PH", { year: "numeric", month: "short", day: "numeric", timeZone: "Asia/Manila" });
const dateTimeFormat = new Intl.DateTimeFormat("en-PH", { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
export const formatAdminDate = (value: string | null) => value ? dateFormat.format(new Date(value)) : "—";
export const formatAdminDateTime = (value: string | null) => value ? dateTimeFormat.format(new Date(value)) : "—";
export const formatSize = (megabytes: number) => megabytes >= 1024 ? `${(megabytes / 1024).toFixed(2)} GB` : `${megabytes.toFixed(1)} MB`;

/** Case-insensitive match across any number of text fields. */
export const matchesSearch = (search: string, ...fields: (string | null | undefined)[]) => {
  const term = search.trim().toLowerCase();
  return !term || fields.some(field => field?.toLowerCase().includes(term));
};
