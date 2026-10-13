import type { AdminActivityLog, AdminManuscript, AdminUser } from "../../../types/admin";
import { addDays } from "./dates";
import { approvedAt, mockManuscripts } from "./manuscripts";
import { archiveDate, importDate, mockBackups, mockPreservationRecords } from "./preservation";
import { fullName, mockUsers } from "./users";

// Audit events derived from the sample records so every entry points at an existing user or manuscript.
type LogDraft = Omit<AdminActivityLog, "id">;

const LOG_WINDOW_START = "2026-04-20";
const userById = new Map(mockUsers.map(user => [user.id, user]));
const admin = userById.get("usr-001")!;
const secondAdmin = userById.get("usr-002")!;
const actor = (user: AdminUser) => ({ userId: user.id, userName: fullName(user), role: user.role });
const system = { userId: null, userName: "System scheduler", role: "system" as const };
const userNamed = (name: string) => mockUsers.find(user => fullName(user) === name)!;
const target = (manuscript: AdminManuscript) => ({ targetType: "Manuscript" as const, targetId: manuscript.id, targetLabel: manuscript.title });

function manuscriptEvents(manuscript: AdminManuscript): LogDraft[] {
  const events: LogDraft[] = [];
  const author = userById.get(manuscript.authorIds[0]);
  const imported = importDate(manuscript);
  if (imported) events.push({ timestamp: imported, ...actor(admin), action: "Manuscript imported", ...target(manuscript), result: "Success", details: "Legacy manuscript record and final PDF imported into the repository." });
  if (author) manuscript.versions.forEach(version => events.push({
    timestamp: version.submittedAt, ...actor(author), action: version.version === 1 ? "Manuscript submitted" : "Manuscript resubmitted",
    ...target(manuscript), result: "Success", details: `Version ${version.version}: ${version.note}.`,
  }));
  if (!manuscript.imported) manuscript.approvals.forEach(approval => {
    const reviewer = userNamed(approval.reviewer);
    const action = approval.stage === "Department Head" ? "Department Head approved manuscript"
      : approval.decision === "Approved" ? "Adviser approved manuscript" : "Adviser requested revision";
    events.push({ timestamp: approval.date, ...actor(reviewer), action, ...target(manuscript), result: "Success", details: `${approval.stage} decision: ${approval.decision}.` });
  });
  const approved = approvedAt(manuscript);
  const qrTime = imported ?? (approved ? addDays(approved, 0, 16) : null);
  if (qrTime && manuscript.qrStatus === "Valid") events.push({ timestamp: addDays(qrTime, 0, 17), ...system, action: "QR verification generated", ...target(manuscript), result: "Success", details: `Demo identifier ${manuscript.qrId} issued for the approved version.` });
  // Failed generations are retried nightly; the log keeps the most recent failed attempt.
  if (qrTime && manuscript.qrStatus === "Generation failed") events.push({ timestamp: addDays("2026-10-11", Number(manuscript.id.slice(3)) % 3, 17), ...system, action: "QR generation failed", ...target(manuscript), result: "Failed", details: "QR image could not be generated on the latest automatic retry; the record remains queued." });
  const archived = archiveDate(manuscript);
  if (archived) events.push({ timestamp: archived, ...actor(secondAdmin), action: "Manuscript archived", ...target(manuscript), result: "Success", details: "Final version moved to long-term preservation storage." });
  return events;
}

const deactivations: Record<string, string> = {
  "usr-004": "2026-06-30T17:05:00+08:00",
  "usr-019": "2026-07-15T10:30:00+08:00",
  "usr-034": "2026-08-25T15:40:00+08:00",
  "usr-044": "2026-09-21T09:15:00+08:00",
};

function accountEvents(): LogDraft[] {
  return mockUsers.flatMap(user => {
    const events: LogDraft[] = [];
    const userTarget = { targetType: "User" as const, targetId: user.id, targetLabel: `${fullName(user)} (${user.email})` };
    events.push({ timestamp: user.createdAt, ...(user.role === "student" ? actor(user) : actor(admin)), action: "User account created", ...userTarget, result: "Success", details: user.role === "student" ? "Student self-registration completed and email verified." : `Account provisioned for the ${user.role.replace("_", " ")} role.` });
    const deactivated = deactivations[user.id];
    if (deactivated) events.push({ timestamp: deactivated, ...actor(admin), action: "Account deactivated", ...userTarget, result: "Success", details: "Account deactivated; existing records were retained." });
    return events;
  });
}

function operationsEvents(): LogDraft[] {
  const backups: LogDraft[] = mockBackups.filter(backup => backup.status !== "In Progress").map(backup => ({
    timestamp: addDays(backup.startedAt, 0, backup.type === "Full" ? 3 : 2),
    ...system, action: backup.status === "Completed" ? "Backup completed" : "Backup failed",
    targetType: "Backup", targetId: backup.id, targetLabel: `${backup.type} backup — ${backup.startedAt.slice(0, 10)}`,
    result: backup.status === "Completed" ? "Success" : "Failed",
    details: backup.status === "Completed" ? `${backup.fileCount} files (${backup.sizeMb} MB) copied to the backup volume.` : "Backup volume did not respond before the timeout; scheduled for retry.",
  }));
  const integrity: LogDraft[] = mockPreservationRecords.filter(record => record.integrityStatus === "Failed").map(record => {
    const manuscript = mockManuscripts.find(item => item.id === record.manuscriptId)!;
    return { timestamp: addDays(record.lastVerifiedAt!, 0, 3), ...system, action: "Integrity verification failed", ...target(manuscript), result: "Failed", details: `Checksum mismatch detected for ${record.fileName}.` };
  });
  const settings: LogDraft[] = [
    { timestamp: "2026-07-20T14:12:00+08:00", ...actor(admin), action: "System settings updated", targetType: "Settings", targetId: null, targetLabel: "Manuscript settings", result: "Success", details: "Maximum upload size changed from 50 MB to 100 MB." },
    { timestamp: "2026-09-02T10:48:00+08:00", ...actor(secondAdmin), action: "System settings updated", targetType: "Settings", targetId: null, targetLabel: "Security settings", result: "Success", details: "Session timeout changed from 60 to 30 minutes." },
  ];
  return [...backups, ...integrity, ...settings];
}

export const mockActivityLogs: AdminActivityLog[] = [...mockManuscripts.flatMap(manuscriptEvents), ...accountEvents(), ...operationsEvents()]
  .filter(log => log.timestamp >= LOG_WINDOW_START)
  .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
  .map((log, index, all) => ({ ...log, id: "log-" + String(all.length - index).padStart(4, "0") }));
