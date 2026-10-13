import type { AdminActivityLog, AdminBackup, AdminManuscript, AdminMockState, AdminSettings, AdminUser } from "../../../types/admin";
import { mockDepartments, mockPrograms } from "./academicStructure";
import { mockActivityLogs } from "./activityLogs";
import { addMinutes, MOCK_NOW } from "./dates";
import { mockManuscripts } from "./manuscripts";
import { mockBackups, mockPreservationRecords } from "./preservation";
import { mockRolePermissions, mockSettings } from "./settings";
import { fullName, mockUsers } from "./users";

// In-memory session store for the Administrator demo. Changes last until the page reloads
// and are never sent to the backend.
const initialState = (): AdminMockState => ({
  departments: mockDepartments, programs: mockPrograms, users: mockUsers, manuscripts: mockManuscripts,
  preservation: mockPreservationRecords, backups: mockBackups, logs: mockActivityLogs, settings: mockSettings, rolePermissions: mockRolePermissions,
});

let state = initialState();
let sessionSequence = 0;
const listeners = new Set<() => void>();

export const getAdminMockState = () => state;
export function subscribeAdminMockState(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function resetAdminMockState() {
  state = initialState();
  sessionSequence = 0;
  listeners.forEach(listener => listener());
}

/** Session timestamps advance from the fixed mock clock so new rows sort first. */
const sessionNow = () => addMinutes(MOCK_NOW, ++sessionSequence);
const nextId = (prefix: string, count: number) => `${prefix}-${String(count + 1).padStart(3, "0")}-demo`;

type LogInput = Pick<AdminActivityLog, "action" | "targetType" | "targetId" | "targetLabel" | "details"> & { result?: AdminActivityLog["result"] };

function commit(update: (current: AdminMockState) => Partial<AdminMockState>, log?: LogInput) {
  const changes = update(state);
  const timestamp = log ? sessionNow() : "";
  const logs = log ? [{
    id: `log-demo-${sessionSequence}`, timestamp, userId: null, userName: "Demo session",
    role: "administrator" as const, result: "Success" as const, ...log, details: `Demo operation: ${log.details}`,
  }, ...state.logs] : state.logs;
  state = { ...state, ...changes, logs };
  listeners.forEach(listener => listener());
}

export type AdminUserInput = Omit<AdminUser, "id" | "createdAt">;
export type AdminImportInput = Pick<AdminManuscript, "title" | "authors" | "adviserName" | "programId" | "academicYear" | "abstract" | "keywords"> & { fileName: string; fileSizeMb: number };

const userLabel = (user: Pick<AdminUser, "firstName" | "lastName" | "email">) => `${fullName(user)} (${user.email})`;

export const adminMockActions = {
  addUser(input: AdminUserInput) {
    const user: AdminUser = { ...input, id: nextId("usr", state.users.length), createdAt: sessionNow() };
    commit(current => ({ users: [user, ...current.users] }),
      { action: "User account created", targetType: "User", targetId: user.id, targetLabel: userLabel(user), details: `Account added for the ${user.role.replace("_", " ")} role.` });
    return user;
  },
  updateUser(id: string, input: AdminUserInput) {
    commit(current => ({ users: current.users.map(user => user.id === id ? { ...user, ...input } : user) }),
      { action: "User account updated", targetType: "User", targetId: id, targetLabel: userLabel(input), details: "Account details edited." });
  },
  setUserStatus(id: string, status: AdminUser["status"]) {
    const user = state.users.find(item => item.id === id);
    if (!user) return;
    commit(current => ({ users: current.users.map(item => item.id === id ? { ...item, status } : item) }),
      { action: status === "Active" ? "Account activated" : "Account deactivated", targetType: "User", targetId: id, targetLabel: userLabel(user), details: `Account status set to ${status}.` });
  },
  importManuscript(input: AdminImportInput) {
    const program = state.programs.find(item => item.id === input.programId);
    if (!program) return null;
    const id = nextId("ms", state.manuscripts.length);
    const now = sessionNow();
    const manuscript: AdminManuscript = {
      id, title: input.title, authors: input.authors, authorIds: [], adviserId: null, adviserName: input.adviserName,
      departmentId: program.departmentId, programId: program.id, academicYear: input.academicYear, status: "approved",
      submittedAt: now, abstract: input.abstract, keywords: input.keywords,
      versions: [{ version: 1, submittedAt: now, note: "Final approved copy imported from legacy records" }],
      approvals: [], repositoryStatus: "Pending archival", qrStatus: "Pending generation", qrId: null, imported: true,
    };
    commit(current => ({
      manuscripts: [manuscript, ...current.manuscripts],
      preservation: [{ id: "pres-" + id.slice(3), manuscriptId: id, fileName: input.fileName, fileSizeMb: input.fileSizeMb, archivedAt: null, integrityStatus: "Pending", lastVerifiedAt: null }, ...current.preservation],
    }), { action: "Manuscript imported", targetType: "Manuscript", targetId: id, targetLabel: manuscript.title, details: "Legacy manuscript record added to the session (no file was uploaded)." });
    return manuscript;
  },
  /** Simulated re-verification: previously failed files stay failed so alerts remain meaningful. */
  verifyIntegrity(recordId: string) {
    const record = state.preservation.find(item => item.id === recordId);
    const manuscript = record && state.manuscripts.find(item => item.id === record.manuscriptId);
    if (!record || !manuscript) return null;
    const integrityStatus = record.integrityStatus === "Failed" ? "Failed" : record.archivedAt ? "Verified" : "Pending";
    commit(current => ({ preservation: current.preservation.map(item => item.id === recordId ? { ...item, integrityStatus, lastVerifiedAt: sessionNow() } : item) }),
      { action: integrityStatus === "Failed" ? "Integrity verification failed" : "Integrity verification run", targetType: "Manuscript", targetId: manuscript.id, targetLabel: manuscript.title,
        result: integrityStatus === "Failed" ? "Failed" : integrityStatus === "Pending" ? "Warning" : "Success", details: `Checksum check for ${record.fileName}: ${integrityStatus}.` });
    return integrityStatus;
  },
  archiveManuscript(manuscriptId: string) {
    const manuscript = state.manuscripts.find(item => item.id === manuscriptId);
    if (!manuscript || manuscript.repositoryStatus !== "Pending archival") return;
    const now = sessionNow();
    commit(current => ({
      manuscripts: current.manuscripts.map(item => item.id === manuscriptId ? { ...item, status: "archived", repositoryStatus: "Archived" } : item),
      preservation: current.preservation.map(item => item.manuscriptId === manuscriptId ? { ...item, archivedAt: now, integrityStatus: "Verified", lastVerifiedAt: now } : item),
    }), { action: "Manuscript archived", targetType: "Manuscript", targetId: manuscriptId, targetLabel: manuscript.title, details: "Final version moved to preservation storage." });
  },
  runBackup(type: AdminBackup["type"]) {
    const files = state.manuscripts.reduce((total, item) => total + item.versions.length, 0) + state.preservation.length;
    const size = Math.round(state.preservation.reduce((total, item) => total + item.fileSizeMb, 0) + 48);
    const backup: AdminBackup = { id: `bkp-demo-${sessionSequence + 1}`, startedAt: sessionNow(), type, fileCount: type === "Full" ? files : 3, sizeMb: type === "Full" ? size : 24, status: "Completed" };
    commit(current => ({ backups: [backup, ...current.backups] }),
      { action: "Backup completed", targetType: "Backup", targetId: backup.id, targetLabel: `${type} backup — demo`, details: `${backup.fileCount} files (${backup.sizeMb} MB) recorded; no real backup was performed.` });
    return backup;
  },
  saveSettings(settings: AdminSettings, changedSections: string[]) {
    commit(() => ({ settings }),
      { action: "System settings updated", targetType: "Settings", targetId: null, targetLabel: changedSections.join(", ") || "System settings", details: "Settings saved in this browser session only." });
  },
};
