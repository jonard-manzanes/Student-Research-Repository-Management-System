import { useState } from "react";
import { AdminBadge, AdminDetailList, AdminPage, AdminResultCount, AdminSearch, AdminSelect, AdminTable, type AdminColumn } from "../../components/admin/AdminUI";
import { StudentSection } from "../../components/student/StudentUI";
import { HeadPaginationControls } from "../../components/workspace/HeadUI";
import { Button, Modal } from "../../components/ui";
import { useAdminData } from "../../hooks/useAdminData";
import { usePagination } from "../../hooks/usePagination";
import type { AdminActivityLog } from "../../types/admin";
import { adminRoleLabels, formatAdminDateTime, matchesSearch } from "../../utils/adminStats";

const emptyFilters = { search: "", from: "", to: "", role: "", action: "" };

export default function Activity_Logs() {
  const { logs } = useAdminData();
  const [filters, setFilters] = useState(emptyFilters);
  const [selected, setSelected] = useState<AdminActivityLog | null>(null);

  // Timestamps are stored in Philippine time, so the date prefix matches the date inputs.
  const rows = logs.filter(log =>
    matchesSearch(filters.search, log.userName, log.targetLabel, log.details, log.action)
    && (!filters.from || log.timestamp.slice(0, 10) >= filters.from)
    && (!filters.to || log.timestamp.slice(0, 10) <= filters.to)
    && (!filters.role || log.role === filters.role)
    && (!filters.action || log.action === filters.action));
  const { pagination, setPage, pageItems } = usePagination(rows, 12);
  const setFilter = (key: keyof typeof emptyFilters, value: string) => { setFilters(current => ({ ...current, [key]: value })); setPage(1); };
  const filtered = Object.values(filters).some(Boolean);
  const roles = [...new Set(logs.map(log => log.role))];
  const actions = [...new Set(logs.map(log => log.action))].sort();

  const columns: AdminColumn<AdminActivityLog>[] = [
    { key: "time", header: "Timestamp", className: "admin-cell-nowrap", render: log => formatAdminDateTime(log.timestamp) },
    { key: "user", header: "User", render: log => log.userName },
    { key: "role", header: "Role", className: "admin-cell-nowrap", render: log => adminRoleLabels[log.role] },
    { key: "action", header: "Action", render: log => log.action },
    { key: "target", header: "Target record", className: "admin-cell-title", render: log => <span className="head-title-clamp" title={log.targetLabel}>{log.targetLabel}</span> },
    { key: "result", header: "Result", render: log => <AdminBadge status={log.result} /> },
    { key: "view", header: "Details", className: "head-table-action admin-cell-actions", render: log => <Button size="sm" variant="quiet" onClick={() => setSelected(log)} aria-label={`View log details: ${log.action}, ${formatAdminDateTime(log.timestamp)}`}>View</Button> },
  ];

  return <AdminPage title="Activity logs" description="Read-only audit trail of account, manuscript, and system events.">
    <StudentSection title="Audit events">
      <form className="head-controls" role="search" onSubmit={event => event.preventDefault()}>
        <AdminSearch id="logs-search" label="Search logs" placeholder="User, record, or details" value={filters.search} onChange={value => setFilter("search", value)} />
        <div className="submit-field head-field"><label htmlFor="logs-from">From</label>
          <input id="logs-from" type="date" value={filters.from} max={filters.to || undefined} onChange={event => setFilter("from", event.target.value)} /></div>
        <div className="submit-field head-field"><label htmlFor="logs-to">To</label>
          <input id="logs-to" type="date" value={filters.to} min={filters.from || undefined} onChange={event => setFilter("to", event.target.value)} /></div>
        <AdminSelect id="logs-role" label="Role" allLabel="All roles" value={filters.role} onChange={value => setFilter("role", value)} options={roles.map(role => ({ value: role, label: adminRoleLabels[role] }))} />
        <AdminSelect id="logs-action" label="Action" allLabel="All actions" value={filters.action} onChange={value => setFilter("action", value)} options={actions.map(action => ({ value: action, label: action }))} />
        {filtered && <Button variant="quiet" onClick={() => { setFilters(emptyFilters); setPage(1); }}>Clear filters</Button>}
      </form>
      <AdminResultCount count={rows.length} noun="event" />
      <AdminTable caption="Activity log entries" columns={columns} rows={pageItems} empty={filtered ? "No log entries match your search or filters." : "No activity recorded yet."} />
      <HeadPaginationControls pagination={pagination} onPage={setPage} />
    </StudentSection>

    {selected && <Modal open title="Log details" onClose={() => setSelected(null)} className="admin-modal" footer={<Button onClick={() => setSelected(null)}>Close</Button>}>
      <AdminDetailList items={[
        { label: "Log ID", value: <span className="admin-mono">{selected.id}</span> },
        { label: "Timestamp", value: formatAdminDateTime(selected.timestamp) },
        { label: "User", value: selected.userName },
        { label: "Role", value: adminRoleLabels[selected.role] },
        { label: "Action", value: selected.action },
        { label: "Result", value: <AdminBadge status={selected.result} /> },
        { label: `Target (${selected.targetType})`, value: selected.targetLabel, wide: true },
        { label: "Details", value: selected.details, wide: true },
      ]} />
    </Modal>}
  </AdminPage>;
}
