import { useCallback, useMemo, useState } from "react";
import { AdminDetailList, AdminPage, AdminResultCount, AdminSearch, AdminSelect, AdminTable, type AdminColumn } from "../../components/admin/AdminUI";
import { StudentSection } from "../../components/student/StudentUI";
import { HeadPaginationControls } from "../../components/workspace/HeadUI";
import { Button, Modal, LoadingState, ErrorState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getAdminActivityLogs } from "../../services/adminActivityLogService";
import { activityLogDate, formatActivityAction, formatActivityDetails, formatActivityTarget } from "../../utils/adminActivityLog";
import { usePagination } from "../../hooks/usePagination";
import type { AdminStoredActivityLog as AdminActivityLog } from "../../types/adminActivityLog";
import { adminRoleLabels, formatAdminDateTime, matchesSearch } from "../../utils/adminStats";

const emptyFilters = { search: "", from: "", to: "", role: "", action: "" };

export default function Activity_Logs() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAdminActivityLogs(token,signal),[token]);
  const resource = useStudentResource(load);
  // Present readable labels everywhere (table, modal, search); keep the raw action code for filtering.
  const logs = useMemo(() => (resource.data?.logs ?? []).map(log => ({ ...log,
    targetLabel: formatActivityTarget(log.targetLabel), details: formatActivityDetails(log.action, log.details) })), [resource.data]);
  const [filters, setFilters] = useState(emptyFilters);
  const [selected, setSelected] = useState<AdminActivityLog | null>(null);

  // Filter calendar dates in the same Philippine timezone used for display.
  const rows = logs.filter(log =>
    matchesSearch(filters.search, log.userName, log.targetLabel, log.details, log.action, formatActivityAction(log.action))
    && (!filters.from || activityLogDate(log.timestamp) >= filters.from)
    && (!filters.to || (activityLogDate(log.timestamp) !== "" && activityLogDate(log.timestamp) <= filters.to))
    && (!filters.role || log.role === filters.role)
    && (!filters.action || log.action === filters.action));
  const { pagination, setPage, pageItems } = usePagination(rows, 12);
  const setFilter = (key: keyof typeof emptyFilters, value: string) => { setFilters(current => ({ ...current, [key]: value })); setPage(1); };
  const filtered = Object.values(filters).some(Boolean);
  const roles = [...new Set(logs.map(log => log.role))];
  const actions = [...new Set(logs.map(log => log.action))]
    .map(action => ({ value: action, label: formatActivityAction(action) }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const columns: AdminColumn<AdminActivityLog>[] = [
    { key: "time", header: "Timestamp", className: "admin-cell-nowrap admin-log-time", render: log => formatAdminDateTime(log.timestamp) },
    { key: "user", header: "User", className: "admin-log-user", render: log => log.userName },
    { key: "role", header: "Role", className: "admin-cell-nowrap admin-log-role", render: log => adminRoleLabels[log.role] },
    { key: "action", header: "Action", className: "admin-log-action", render: log => formatActivityAction(log.action) },
    { key: "target", header: "Target record", className: "admin-cell-title admin-log-target", render: log => <span className="head-title-clamp" title={log.targetLabel}>{log.targetLabel}</span> },
    { key: "view", header: "Details", className: "head-table-action admin-cell-actions", render: log => <Button size="sm" variant="quiet" onClick={() => setSelected(log)} aria-label={`View log details: ${formatActivityAction(log.action)},${formatAdminDateTime(log.timestamp)}`}>View</Button> },
  ];

  if (resource.isLoading || resource.error || !resource.data) return <AdminPage title="Activity logs" description="Read-only audit trail of account, manuscript, and system events.">
    {resource.isLoading ? <LoadingState label="Loading activity logs"/> : <><ErrorState title="Could not load activity logs" description={resource.error || 'Logs unavailable.'}/><Button onClick={resource.refresh}>Try again</Button></>}
  </AdminPage>;
  return <AdminPage title="Activity logs" description="Read-only audit trail of account, manuscript, and system events.">
    <StudentSection title="Search and filters">
      <form className="head-controls" role="search" onSubmit={event => event.preventDefault()}>
        <AdminSearch id="logs-search" label="Search logs" placeholder="User, record, or details" value={filters.search} onChange={value => setFilter("search", value)} />
        <div className="submit-field head-field"><label htmlFor="logs-from">From</label>
          <input id="logs-from" type="date" value={filters.from} max={filters.to || undefined} onChange={event => setFilter("from", event.target.value)} /></div>
        <div className="submit-field head-field"><label htmlFor="logs-to">To</label>
          <input id="logs-to" type="date" value={filters.to} min={filters.from || undefined} onChange={event => setFilter("to", event.target.value)} /></div>
        <AdminSelect id="logs-role" label="Role" allLabel="All roles" value={filters.role} onChange={value => setFilter("role", value)} options={roles.map(role => ({ value: role, label: adminRoleLabels[role] }))} />
        <AdminSelect id="logs-action" label="Action" allLabel="All actions" value={filters.action} onChange={value => setFilter("action", value)} options={actions} />
        {filtered && <Button variant="quiet" onClick={() => { setFilters(emptyFilters); setPage(1); }}>Clear filters</Button>}
      </form>
    </StudentSection>
    <StudentSection title="Audit events" className="admin-logs-section">
      <p className="head-note">Newest events first. Roles reflect current account records.</p>
      <AdminResultCount count={rows.length} noun="event" />
      <AdminTable caption="Activity log entries" columns={columns} rows={pageItems} onRowClick={setSelected} empty={filtered ? "No log entries match your search or filters." : "No activity recorded yet."} />
      <HeadPaginationControls pagination={pagination} onPage={setPage} />
    </StudentSection>

    {selected && <Modal open title="Log details" onClose={() => setSelected(null)} className="admin-modal" footer={<Button onClick={() => setSelected(null)}>Close</Button>}>
      <AdminDetailList items={[
        { label: "Log ID", value: <span className="admin-mono">{selected.id}</span> },
        { label: "Timestamp", value: formatAdminDateTime(selected.timestamp) },
        { label: "User", value: selected.userName },
        { label: "Role", value: adminRoleLabels[selected.role] },
        { label: "Action", value: formatActivityAction(selected.action) },
        { label: "Target record", value: selected.targetLabel, wide: true },
        { label: "Details", value: selected.details || "No additional details recorded.", wide: true },
      ]} />
    </Modal>}
  </AdminPage>;
}
