import { useState } from "react";
import { AdminBadge, AdminPage, AdminResultCount, AdminSearch, AdminSelect, AdminTable, type AdminColumn } from "../../components/admin/AdminUI";
import { ImportManuscriptModal } from "../../components/admin/ImportManuscriptModal";
import { ManuscriptDetailModal } from "../../components/admin/ManuscriptDetailModal";
import { StudentSection } from "../../components/student/StudentUI";
import { HeadPaginationControls, HeadSummary } from "../../components/workspace/HeadUI";
import { Button } from "../../components/ui";
import { useAdminData } from "../../hooks/useAdminData";
import { useAuth } from "../../hooks/useAuth";
import { getAdminRepository } from "../../services/historicalImportService";
import type { RepositoryAdminData } from "../../types/historicalImport";
import { usePagination } from "../../hooks/usePagination";
import { showNotification } from "../../services/notificationService";
import type { AdminManuscript } from "../../types/admin";
import { adminManuscriptStatuses, adminManuscriptStatusLabels, adminManuscriptTone, formatAdminDate, isApproved, lookupNames, matchesSearch } from "../../utils/adminStats";

const emptyFilters = { search: "", department: "", status: "", year: "", qr: "" };
const sorters: Record<string, { label: string; compare: (a: AdminManuscript, b: AdminManuscript) => number }> = {
  newest: { label: "Newest submission", compare: (a, b) => b.submittedAt.localeCompare(a.submittedAt) },
  oldest: { label: "Oldest submission", compare: (a, b) => a.submittedAt.localeCompare(b.submittedAt) },
  title: { label: "Title A–Z", compare: (a, b) => a.title.localeCompare(b.title) },
  year: { label: "Academic year", compare: (a, b) => b.academicYear.localeCompare(a.academicYear) || a.title.localeCompare(b.title) },
};

export default function Repository_Management() {
  const data = useAdminData();
  const names = lookupNames(data);
  const [filters, setFilters] = useState(emptyFilters);
  const [sort, setSort] = useState("newest");
  const [selected, setSelected] = useState<AdminManuscript | null>(null);
  const { token } = useAuth();
  const [importData, setImportData] = useState<RepositoryAdminData | null>(null);
  const [loadingImport, setLoadingImport] = useState(false);

  async function openImport() {
    setLoadingImport(true);
    try {
      setImportData(await getAdminRepository(token));
    } catch (error) {
      showNotification("error", error instanceof Error ? error.message : "Unable to load import options.");
    } finally {
      setLoadingImport(false);
    }
  }

  const manuscripts = data.manuscripts.filter(item =>
    matchesSearch(filters.search, item.title, item.authors.join(" "), item.keywords.join(" "), item.adviserName)
    && (!filters.department || item.departmentId === filters.department)
    && (!filters.status || item.status === filters.status)
    && (!filters.year || item.academicYear === filters.year)
    && (!filters.qr || item.qrStatus === filters.qr)).sort(sorters[sort].compare);
  const { pagination, setPage, pageItems } = usePagination(manuscripts, 10);
  const setFilter = (key: keyof typeof emptyFilters, value: string) => { setFilters(current => ({ ...current, [key]: value })); setPage(1); };
  const filtered = Object.values(filters).some(Boolean);
  const years = [...new Set(data.manuscripts.map(item => item.academicYear))].sort().reverse();
  const qrStatuses = [...new Set(data.manuscripts.map(item => item.qrStatus))].sort();

  const columns: AdminColumn<AdminManuscript>[] = [
    { key: "title", header: "Research title", className: "head-manuscript-title admin-cell-title", render: item => <span className="head-title-clamp" title={item.title}>{item.title}</span> },
    { key: "authors", header: "Authors", render: item => <span className="head-title-clamp">{item.authors.join(", ")}</span> },
    { key: "department", header: "Department", render: item => names.departmentCode(item.departmentId) },
    { key: "program", header: "Program", render: item => names.programCode(item.programId) },
    { key: "year", header: "Academic year", className: "admin-cell-nowrap", render: item => item.academicYear },
    { key: "status", header: "Approval status", render: item => <span className={"status-badge status-" + adminManuscriptTone(item.status)}>{adminManuscriptStatusLabels[item.status]}</span> },
    { key: "submitted", header: "Submitted", className: "admin-cell-nowrap", render: item => formatAdminDate(item.submittedAt) },
    { key: "record", header: "Repository record", render: item => <AdminBadge status={item.repositoryStatus} /> },
    { key: "qr", header: "QR verification", render: item => <AdminBadge status={item.qrStatus} /> },
    { key: "actions", header: "Actions", className: "head-table-action admin-cell-actions", render: item => <Button size="sm" variant="quiet" onClick={() => setSelected(item)} aria-label={"View details: " + item.title}>View</Button> },
  ];

  return <AdminPage title="Repository management" description="Manuscript records, approval progress, and repository publication status."
    action={<Button variant="primary" disabled={loadingImport} onClick={openImport}>{loadingImport ? "Loading import options…" : "Import existing manuscript"}</Button>}>
    <HeadSummary items={[
      { label: "Manuscript records", value: data.manuscripts.length, helper: `${data.manuscripts.filter(item => item.imported).length} imported legacy records` },
      { label: "In approval workflow", value: data.manuscripts.filter(item => !isApproved(item)).length, helper: "Submitted through department head review" },
      { label: "Published", value: data.manuscripts.filter(item => item.repositoryStatus === "Published").length, helper: `${data.manuscripts.filter(item => item.repositoryStatus === "Pending archival").length} pending archival` },
      { label: "Archived", value: data.manuscripts.filter(item => item.repositoryStatus === "Archived").length, helper: "In long-term preservation" },
    ]} />

    <StudentSection title="Manuscript records">
      <form className="head-controls" role="search" onSubmit={event => event.preventDefault()}>
        <AdminSearch id="repo-search" label="Search manuscripts" placeholder="Title, author, adviser, or keyword" value={filters.search} onChange={value => setFilter("search", value)} />
        <AdminSelect id="repo-department" label="Department" allLabel="All departments" value={filters.department} onChange={value => setFilter("department", value)} options={data.departments.map(item => ({ value: item.id, label: item.name }))} />
        <AdminSelect id="repo-status" label="Approval status" allLabel="All statuses" value={filters.status} onChange={value => setFilter("status", value)} options={adminManuscriptStatuses.map(value => ({ value, label: adminManuscriptStatusLabels[value] }))} />
        <AdminSelect id="repo-year" label="Academic year" allLabel="All years" value={filters.year} onChange={value => setFilter("year", value)} options={years.map(value => ({ value, label: value }))} />
        <AdminSelect id="repo-qr" label="QR status" allLabel="All QR statuses" value={filters.qr} onChange={value => setFilter("qr", value)} options={qrStatuses.map(value => ({ value, label: value }))} />
        <AdminSelect id="repo-sort" label="Sort by" value={sort} onChange={setSort} options={Object.entries(sorters).map(([value, sorter]) => ({ value, label: sorter.label }))} />
        {filtered && <Button variant="quiet" onClick={() => { setFilters(emptyFilters); setPage(1); }}>Clear filters</Button>}
      </form>
      <AdminResultCount count={manuscripts.length} noun="manuscript" />
      <AdminTable caption="Repository manuscript records" columns={columns} rows={pageItems} empty={filtered ? "No manuscripts match your search or filters." : "No manuscript records yet."} />
      <HeadPaginationControls pagination={pagination} onPage={setPage} />
    </StudentSection>

    {selected && <ManuscriptDetailModal manuscript={selected} department={names.department(selected.departmentId)} program={names.program(selected.programId)} onClose={() => setSelected(null)} />}
    {importData && <ImportManuscriptModal data={importData} onClose={() => setImportData(null)} onSaved={() => {
      showNotification("success", "Historical manuscript saved for administrator verification.");
      setImportData(null);
    }} />}
  </AdminPage>;
}
