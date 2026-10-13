import { useState } from "react";
import { AdminBadge, AdminPage, AdminResultCount, AdminSearch, AdminSelect, AdminTable, type AdminColumn } from "../../components/admin/AdminUI";
import { StudentSection } from "../../components/student/StudentUI";
import { HeadPaginationControls, HeadSummary } from "../../components/workspace/HeadUI";
import { useAdminData } from "../../hooks/useAdminData";
import { usePagination } from "../../hooks/usePagination";
import type { AdminManuscript } from "../../types/admin";
import { approvedAt } from "../../data/mock/admin/manuscripts";
import { formatAdminDate, isApproved, lookupNames, matchesSearch } from "../../utils/adminStats";

export default function QR_Verification() {
  const data = useAdminData();
  const names = lookupNames(data);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const approved = data.manuscripts.filter(isApproved);
  const rows = approved.filter(item => matchesSearch(search, item.title, item.qrId) && (!status || item.qrStatus === status))
    .sort((a, b) => (approvedAt(b) ?? b.submittedAt).localeCompare(approvedAt(a) ?? a.submittedAt));
  const { pagination, setPage, pageItems } = usePagination(rows, 10);
  const count = (value: AdminManuscript["qrStatus"]) => approved.filter(item => item.qrStatus === value).length;

  const columns: AdminColumn<AdminManuscript>[] = [
    { key: "title", header: "Research title", className: "head-manuscript-title admin-cell-title", render: item => <span className="head-title-clamp" title={item.title}>{item.title}</span> },
    { key: "program", header: "Program", render: item => names.programCode(item.programId) },
    { key: "approved", header: "Approved", className: "admin-cell-nowrap", render: item => formatAdminDate(approvedAt(item)) },
    { key: "id", header: "Demo QR identifier", render: item => item.qrId ? <span className="admin-mono">{item.qrId}</span> : <span className="admin-cell-muted">Not issued</span> },
    { key: "status", header: "QR status", render: item => <AdminBadge status={item.qrStatus} /> },
  ];

  return <AdminPage title="QR verification management" description="QR records for approved manuscript versions. Sample identifiers do not verify real manuscripts.">
    <HeadSummary items={[
      { label: "Approved manuscripts", value: approved.length, helper: "Eligible for QR verification" },
      { label: "Valid QR records", value: count("Valid") },
      { label: "Pending generation", value: count("Pending generation") },
      { label: "Generation failed", value: count("Generation failed"), helper: "Shown as alerts on the dashboard" },
    ]} />
    <StudentSection title="QR records">
      <form className="head-controls" role="search" onSubmit={event => event.preventDefault()}>
        <AdminSearch id="qr-search" label="Search QR records" placeholder="Title or identifier" value={search} onChange={value => { setSearch(value); setPage(1); }} />
        <AdminSelect id="qr-status" label="QR status" allLabel="All statuses" value={status} onChange={value => { setStatus(value); setPage(1); }}
          options={["Valid", "Pending generation", "Generation failed"].map(value => ({ value, label: value }))} />
      </form>
      <AdminResultCount count={rows.length} noun="record" />
      <AdminTable caption="QR verification records" columns={columns} rows={pageItems} empty="No QR records match your search or filters." />
      <HeadPaginationControls pagination={pagination} onPage={setPage} />
    </StudentSection>
  </AdminPage>;
}
