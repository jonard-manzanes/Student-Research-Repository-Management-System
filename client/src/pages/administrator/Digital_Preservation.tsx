import { useState } from "react";
import { AdminBadge, AdminPage, AdminResultCount, AdminSearch, AdminSelect, AdminTable, ConfirmDialog, type AdminColumn } from "../../components/admin/AdminUI";
import { StudentSection } from "../../components/student/StudentUI";
import { HeadPaginationControls, HeadSummary } from "../../components/workspace/HeadUI";
import { Button } from "../../components/ui";
import { adminActions, useAdminData } from "../../hooks/useAdminData";
import { usePagination } from "../../hooks/usePagination";
import { showNotification } from "../../services/notificationService";
import type { AdminBackup, AdminPreservationRecord } from "../../types/admin";
import { formatAdminDate, formatAdminDateTime, formatSize, matchesSearch, preservationStats } from "../../utils/adminStats";

type PreservationRow = AdminPreservationRecord & { title: string; pendingArchival: boolean };
const recordSorters: Record<string, { label: string; compare: (a: PreservationRow, b: PreservationRow) => number }> = {
  archived: { label: "Archive date (newest)", compare: (a, b) => (b.archivedAt ?? "9").localeCompare(a.archivedAt ?? "9") },
  size: { label: "File size (largest)", compare: (a, b) => b.fileSizeMb - a.fileSizeMb },
  verified: { label: "Last verification", compare: (a, b) => (b.lastVerifiedAt ?? "").localeCompare(a.lastVerifiedAt ?? "") },
  title: { label: "Title A–Z", compare: (a, b) => a.title.localeCompare(b.title) },
};

export default function Digital_Preservation() {
  const data = useAdminData();
  const stats = preservationStats(data);
  const [search, setSearch] = useState("");
  const [integrity, setIntegrity] = useState("");
  const [sort, setSort] = useState("archived");
  const [backupStatus, setBackupStatus] = useState("");
  const [confirmBackup, setConfirmBackup] = useState(false);

  const titles = new Map(data.manuscripts.map(item => [item.id, item]));
  const rows: PreservationRow[] = data.preservation.map(record => ({
    ...record, title: titles.get(record.manuscriptId)?.title ?? "Unknown manuscript",
    pendingArchival: titles.get(record.manuscriptId)?.repositoryStatus === "Pending archival",
  })).filter(row => matchesSearch(search, row.title, row.fileName) && (!integrity || row.integrityStatus === integrity)).sort(recordSorters[sort].compare);
  const records = usePagination(rows, 8);
  const backups = data.backups.filter(backup => !backupStatus || backup.status === backupStatus);
  const backupPages = usePagination(backups, 6);

  const verify = (row: PreservationRow) => {
    const result = adminActions.verifyIntegrity(row.id);
    showNotification(result === "Failed" ? "error" : result === "Pending" ? "warning" : "success",
      result === "Failed" ? `Demo check: ${row.fileName} still fails verification.` : result === "Pending" ? `Demo check: ${row.fileName} is waiting for archival before verification.` : `Demo check: ${row.fileName} verified.`);
  };

  const recordColumns: AdminColumn<PreservationRow>[] = [
    { key: "title", header: "Manuscript title", className: "head-manuscript-title admin-cell-title", render: row => <span className="head-title-clamp" title={row.title}>{row.title}</span> },
    { key: "file", header: "File name", render: row => <span className="admin-mono">{row.fileName}</span> },
    { key: "size", header: "File size", className: "admin-cell-nowrap", render: row => formatSize(row.fileSizeMb) },
    { key: "archived", header: "Archive date", className: "admin-cell-nowrap", render: row => row.archivedAt ? formatAdminDate(row.archivedAt) : <AdminBadge status="Pending archival" /> },
    { key: "integrity", header: "Integrity", render: row => <AdminBadge status={row.integrityStatus} /> },
    { key: "verified", header: "Last verified", className: "admin-cell-nowrap", render: row => formatAdminDateTime(row.lastVerifiedAt) },
    { key: "actions", header: "Actions", className: "head-table-action admin-cell-actions", render: row => <>
      <Button size="sm" variant="quiet" onClick={() => verify(row)} aria-label={"Run demo verification for " + row.fileName}>Verify</Button>
      {row.pendingArchival && <Button size="sm" onClick={() => { adminActions.archiveManuscript(row.manuscriptId); showNotification("success", `Demo archival completed for ${row.fileName}.`); }}>Archive</Button>}
    </> },
  ];
  const backupColumns: AdminColumn<AdminBackup>[] = [
    { key: "date", header: "Backup date", className: "admin-cell-nowrap", render: backup => formatAdminDateTime(backup.startedAt) },
    { key: "type", header: "Backup type", render: backup => backup.type },
    { key: "files", header: "File count", render: backup => backup.fileCount.toLocaleString() },
    { key: "size", header: "Backup size", className: "admin-cell-nowrap", render: backup => formatSize(backup.sizeMb) },
    { key: "status", header: "Status", render: backup => <AdminBadge status={backup.status} /> },
  ];

  return <AdminPage title="Digital preservation" description="Archived manuscript files, integrity verification, and backup history."
    action={<Button variant="primary" onClick={() => setConfirmBackup(true)}>Run demo backup</Button>}>
    <HeadSummary items={[
      { label: "Total archived manuscripts", value: stats.archived, helper: `${stats.total - stats.archived} awaiting archival` },
      { label: "Storage used", value: formatSize(stats.storageMb), helper: `${stats.total} preserved PDF files` },
      { label: "Integrity check status", value: `${stats.verified} of ${stats.total} verified`, helper: `${stats.pending} pending · ${stats.failed} failed` },
      { label: "Latest backup", value: stats.latestBackup ? formatAdminDate(stats.latestBackup.startedAt) : "None", helper: stats.latestBackup ? `${stats.latestBackup.type} · ${formatSize(stats.latestBackup.sizeMb)}` : undefined },
    ]} />

    <StudentSection title="Preservation records" description="Verify and Archive run simulated demo operations only.">
      <form className="head-controls" role="search" onSubmit={event => event.preventDefault()}>
        <AdminSearch id="pres-search" label="Search records" placeholder="Title or file name" value={search} onChange={value => { setSearch(value); records.setPage(1); }} />
        <AdminSelect id="pres-integrity" label="Integrity status" allLabel="All statuses" value={integrity} onChange={value => { setIntegrity(value); records.setPage(1); }} options={["Verified", "Pending", "Failed"].map(value => ({ value, label: value }))} />
        <AdminSelect id="pres-sort" label="Sort by" value={sort} onChange={setSort} options={Object.entries(recordSorters).map(([value, sorter]) => ({ value, label: sorter.label }))} />
      </form>
      <AdminResultCount count={rows.length} noun="record" />
      <AdminTable caption="Preservation records" columns={recordColumns} rows={records.pageItems} empty="No preservation records match your search or filters." />
      <HeadPaginationControls pagination={records.pagination} onPage={records.setPage} />
    </StudentSection>

    <StudentSection title="Backup history" action={<div className="head-controls">
      <AdminSelect id="backup-status" label="Status" allLabel="All statuses" value={backupStatus} onChange={value => { setBackupStatus(value); backupPages.setPage(1); }} options={["Completed", "Failed", "In Progress"].map(value => ({ value, label: value }))} />
    </div>}>
      <AdminTable caption="Backup history" columns={backupColumns} rows={backupPages.pageItems} empty="No backups match this status." />
      <HeadPaginationControls pagination={backupPages.pagination} onPage={backupPages.setPage} />
    </StudentSection>

    <ConfirmDialog open={confirmBackup} title="Run demo backup" confirmLabel="Run backup" onClose={() => setConfirmBackup(false)}
      message="This adds a simulated full backup entry to the history for this session. No files are copied and no real backup runs."
      onConfirm={() => {
        const backup = adminActions.runBackup("Full");
        showNotification("success", `Demo backup recorded: ${backup.fileCount} files, ${formatSize(backup.sizeMb)}.`);
        setConfirmBackup(false);
        setBackupStatus("");
        backupPages.setPage(1);
      }} />
  </AdminPage>;
}
