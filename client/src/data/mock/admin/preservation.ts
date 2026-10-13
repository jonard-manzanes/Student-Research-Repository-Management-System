import type { AdminBackup, AdminIntegrityStatus, AdminManuscript, AdminPreservationRecord } from "../../../types/admin";
import { mockPrograms } from "./academicStructure";
import { addDays, atTime } from "./dates";
import { mockManuscripts } from "./manuscripts";

// Sample archival copies for manuscripts that are archived or awaiting archival.
const failedIntegrity = new Set(["ms-018", "ms-038"]);
const queuedReverification = new Set(["ms-050"]);
const LAST_INTEGRITY_RUN = "2026-10-12T03:00:00+08:00";

/** Archive date for archived records; earlier academic years were archived after their import. */
export function archiveDate(manuscript: AdminManuscript) {
  if (manuscript.status !== "archived") return null;
  const n = Number(manuscript.id.slice(3));
  return manuscript.academicYear === "2024-2025"
    ? atTime(addDays("2026-04-06", n % 20), 10, n % 60)
    : atTime(addDays(`${manuscript.academicYear.slice(5)}-08-04`, n % 20), 14, n % 60);
}

/** Legacy records are imported a few days before archival, or in September 2026 when still pending. */
export function importDate(manuscript: AdminManuscript) {
  if (!manuscript.imported) return null;
  const archived = archiveDate(manuscript);
  return archived ? addDays(archived, -3, 9) : atTime(addDays("2026-09-14", Number(manuscript.id.slice(3)) % 10), 11, 20);
}

function integrityFor(manuscript: AdminManuscript): { status: AdminIntegrityStatus; verifiedAt: string | null } {
  if (manuscript.repositoryStatus === "Pending archival") return { status: "Pending", verifiedAt: null };
  if (failedIntegrity.has(manuscript.id)) return { status: "Failed", verifiedAt: LAST_INTEGRITY_RUN };
  if (queuedReverification.has(manuscript.id)) return { status: "Pending", verifiedAt: "2026-10-05T03:00:00+08:00" };
  return { status: "Verified", verifiedAt: LAST_INTEGRITY_RUN };
}

export const mockPreservationRecords: AdminPreservationRecord[] = mockManuscripts
  .filter(manuscript => manuscript.repositoryStatus === "Archived" || manuscript.repositoryStatus === "Pending archival")
  .map(manuscript => {
    const n = Number(manuscript.id.slice(3));
    const program = mockPrograms.find(item => item.id === manuscript.programId)!;
    const integrity = integrityFor(manuscript);
    return {
      id: "pres-" + manuscript.id.slice(3),
      manuscriptId: manuscript.id,
      fileName: `${program.code}_${manuscript.academicYear.slice(5)}_${manuscript.id.toUpperCase()}_final.pdf`,
      fileSizeMb: Math.round((2.1 + ((n * 37) % 120) / 10) * 10) / 10,
      archivedAt: archiveDate(manuscript),
      integrityStatus: integrity.status,
      lastVerifiedAt: integrity.verifiedAt,
    };
  });

// Two weeks of nightly backups plus a manual full backup currently running.
const storedFiles = mockManuscripts.reduce((total, manuscript) => total + manuscript.versions.length, 0) + mockPreservationRecords.length;
const archiveSize = mockPreservationRecords.reduce((total, record) => total + record.fileSizeMb, 0);

export const mockBackups: AdminBackup[] = [
  ...Array.from({ length: 15 }, (_, day): AdminBackup => {
    const date = addDays("2026-09-30", day).slice(0, 10);
    const full = new Date(date + "T12:00:00Z").getUTCDay() === 0; // Weekly full backup on Sundays
    return {
      id: "bkp-" + date.replaceAll("-", ""),
      startedAt: atTime(date, 2),
      type: full ? "Full" : "Incremental",
      fileCount: full ? storedFiles : 2 + ((day * 5) % 9),
      sizeMb: full ? Math.round(archiveSize + 48) : 18 + ((day * 23) % 70),
      status: date === "2026-10-08" ? "Failed" : "Completed",
    };
  }),
  { id: "bkp-20261014-manual", startedAt: "2026-10-14T08:40:00+08:00", type: "Full" as const, fileCount: storedFiles, sizeMb: Math.round(archiveSize + 48), status: "In Progress" as const },
].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
