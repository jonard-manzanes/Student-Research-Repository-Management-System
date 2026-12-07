import { useCallback, useEffect, useState } from "react";
import { Pencil, Trash2, UserCheck, UserX } from "lucide-react";
import { AdminBadge, AdminPage, AdminResultCount, AdminSearch, AdminSelect, AdminTable, ConfirmDialog, type AdminColumn } from "../../components/admin/AdminUI";
import { UserFormModal } from "../../components/admin/UserFormModal";
import { StudentSection } from "../../components/student/StudentUI";
import { HeadPaginationControls, HeadSummary } from "../../components/workspace/HeadUI";
import { Button, LoadingState, ErrorState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { deleteAdminUser, getAdminUsers, saveAdminUser } from "../../services/adminUserService";
import { usePagination } from "../../hooks/usePagination";
import { showNotification } from "../../services/notificationService";
import type { AdminUser } from "../../types/admin";
import type { UserRole } from "../../types/User";
import { adminRoleLabels, formatAdminDate, formatAdminDateTime, lookupNames, matchesSearch } from "../../utils/adminStats";

const roleOrder: UserRole[] = ["student", "adviser", "department_head", "administrator"];
const emptyFilters = { search: "", role: "", department: "", status: "" };

export default function User_Management() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAdminUsers(token, signal), [token]);
  const resource = useStudentResource(load, true);
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") resource.refresh(); }, 15_000);
    return () => window.clearInterval(timer);
  }, [resource.refresh]);
  const data = resource.data ?? { users: [], departments: [], programs: [] };
  const [saving, setSaving] = useState(false);
  const names = lookupNames(data);
  const [filters, setFilters] = useState(emptyFilters);
  const [editing, setEditing] = useState<AdminUser | "new" | null>(null);
  const [statusTarget, setStatusTarget] = useState<AdminUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);

  const users = data.users.filter(user =>
    matchesSearch(filters.search, `${user.firstName} ${user.middleInitial ?? ""} ${user.lastName}`, user.email)
    && (!filters.role || user.role === filters.role)
    && (!filters.department || user.departmentId === filters.department)
    && (!filters.status || user.status === filters.status));
  const { pagination, setPage, pageItems } = usePagination(users, 10);
  const setFilter = (key: keyof typeof emptyFilters, value: string) => { setFilters(current => ({ ...current, [key]: value })); setPage(1); };
  const filtered = Object.values(filters).some(Boolean);

  const columns: AdminColumn<AdminUser>[] = [
    { key: "name", header: "Full name", className: "head-manuscript-title admin-cell-title", render: user => <>{user.firstName} {user.middleInitial ? `${user.middleInitial} ` : ""}{user.lastName}<span className="admin-subtext">{user.email}</span></> },
    { key: "role", header: "Role", className: "admin-cell-nowrap", render: user => adminRoleLabels[user.role] },
    { key: "department", header: "Department", className: "admin-user-secondary", render: user => user.role === "administrator" ? "Administration" : names.department(user.departmentId).replace("Department of ", "") },
    { key: "program", header: "Program", className: "admin-user-secondary", render: user => user.programId ? names.programCode(user.programId) : <span className="admin-cell-muted">Not applicable</span> },
    { key: "status", header: "Status", render: user => <><AdminBadge status={user.status} />{user.accountStatus && user.accountStatus !== "approved" && <span className="admin-subtext" title={user.rejectionReason || undefined}>{user.accountStatus === "pending" ? "Awaiting head approval" : "Rejected"}</span>}</> },
    { key: "created", header: "Date created", className: "admin-cell-nowrap admin-user-secondary", render: user => formatAdminDate(user.createdAt) },
    { key: "lastSeen", header: "Last seen", className: "admin-cell-nowrap admin-user-secondary", render: user => user.lastSeenAt ? formatAdminDateTime(user.lastSeenAt) : <span className="admin-cell-muted">Never</span> },
    { key: "actions", header: "Actions", className: "head-table-action admin-cell-actions admin-user-actions", render: user => <>
      <Button size="sm" variant="quiet" className="admin-user-edit" title="Edit user" onClick={() => setEditing(user)} aria-label={`Edit ${user.firstName} ${user.middleInitial ? `${user.middleInitial} ` : ""}${user.lastName}`}><Pencil size={16} aria-hidden="true" /></Button>
      <Button size="sm" variant={user.status === "Active" ? "danger" : "secondary"} title={user.status === "Active" ? "Deactivate user" : "Activate user"} aria-label={`${user.status === "Active" ? "Deactivate" : "Activate"} ${user.firstName} ${user.lastName}`} onClick={() => setStatusTarget(user)}>{user.status === "Active" ? <UserX size={16} aria-hidden="true" /> : <UserCheck size={16} aria-hidden="true" />}</Button>
      <Button size="sm" variant="danger" title="Delete user" aria-label={`Delete ${user.firstName} ${user.lastName}`} disabled={saving} onClick={() => setDeleteTarget(user)}><Trash2 size={16} aria-hidden="true" /></Button>
    </> },
  ];

  const confirmDelete = async () => {
    if (!deleteTarget || saving) return;
    setSaving(true);
    try {
      await deleteAdminUser(token, deleteTarget.id);
      showNotification("success", "Account deleted.");
      setDeleteTarget(null);
      resource.refresh();
    } catch (error) { showNotification("error", error instanceof Error ? error.message : "Unable to delete account."); }
    finally { setSaving(false); }
  };

  const confirmStatus = async () => {
    if (!statusTarget) return;
    const status = statusTarget.status === "Active" ? "Inactive" : "Active";
    if (saving) return;
    setSaving(true);
    try {
      await saveAdminUser(token, { ...statusTarget, status }, statusTarget.id);
      showNotification("success", "Account status updated.");
      setStatusTarget(null);
      resource.refresh();
    } catch (error) { showNotification("error", error instanceof Error ? error.message : "Unable to update account."); }
    finally { setSaving(false); }
  };

  if (!resource.data || resource.error) return <AdminPage title="User management" description="Accounts, roles, and access status across the repository.">
    {resource.isLoading ? <LoadingState label="Loading accounts" /> : <><ErrorState title="Could not load users" description={resource.error || "Accounts unavailable."} /><Button onClick={resource.refresh}>Try again</Button></>}
  </AdminPage>;
  return <AdminPage title="User management" description="Accounts, roles, and access status across the repository."
    action={<Button variant="primary" onClick={() => setEditing("new")}>Add user</Button>}>
    <HeadSummary items={roleOrder.map(role => {
      const inRole = data.users.filter(user => user.role === role);
      return { label: adminRoleLabels[role] + "s", value: inRole.length, helper: `${inRole.filter(user => user.status === "Active").length} active` };
    })} />

    <StudentSection title="Accounts" className="admin-users-section">
      <form className="head-controls" role="search" onSubmit={event => event.preventDefault()}>
        <AdminSearch id="users-search" label="Search users" placeholder="Name or email" value={filters.search} onChange={value => setFilter("search", value)} />
        <AdminSelect id="users-role" label="Role" allLabel="All roles" value={filters.role} onChange={value => setFilter("role", value)} options={roleOrder.map(role => ({ value: role, label: adminRoleLabels[role] }))} />
        <AdminSelect id="users-department" label="Department" allLabel="All departments" value={filters.department} onChange={value => setFilter("department", value)} options={data.departments.map(item => ({ value: item.id, label: item.name }))} />
        <AdminSelect id="users-status" label="Status" allLabel="All statuses" value={filters.status} onChange={value => setFilter("status", value)} options={["Active", "Inactive"].map(value => ({ value, label: value }))} />
        {filtered && <Button variant="quiet" onClick={() => { setFilters(emptyFilters); setPage(1); }}>Clear filters</Button>}
      </form>
      <AdminResultCount count={users.length} noun="account" />
      <AdminTable caption="User accounts" columns={columns} rows={pageItems} onRowClick={setEditing} empty={filtered ? "No accounts match your search or filters." : "No accounts yet."} />
      <HeadPaginationControls pagination={pagination} onPage={setPage} />
    </StudentSection>

    {editing && <UserFormModal key={editing === "new" ? "new" : editing.id} user={editing === "new" ? null : editing}
      users={data.users} departments={data.departments} programs={data.programs} onClose={() => setEditing(null)}
      onSave={async input => {
        const result = await saveAdminUser(token, input, editing === "new" ? undefined : editing.id);
        showNotification("success", result.verificationRequired ? "Account created. A verification email was sent; the user must verify before signing in." : "Account saved.");
        setEditing(null);
        resource.refresh();
      }} />}

    <ConfirmDialog open={statusTarget !== null} onClose={() => { if (!saving) setStatusTarget(null); }} onConfirm={confirmStatus}
      danger={statusTarget?.status === "Active"}
      title={statusTarget?.status === "Active" ? "Deactivate account" : "Activate account"}
      confirmLabel={statusTarget?.status === "Active" ? "Deactivate" : "Activate"}
      message={statusTarget && <>{statusTarget.status === "Active" ? "Deactivating" : "Activating"} <strong>{statusTarget.firstName} {statusTarget.middleInitial ? `${statusTarget.middleInitial} ` : ""}{statusTarget.lastName}</strong> changes access to the repository.</>} />
    <ConfirmDialog open={deleteTarget !== null} onClose={() => { if (!saving) setDeleteTarget(null); }} onConfirm={confirmDelete}
      danger title="Delete account" confirmLabel="Delete"
      message={deleteTarget && <>Permanently delete <strong>{deleteTarget.firstName} {deleteTarget.lastName}</strong>? This cannot be undone. Accounts with linked records must be deactivated instead.</>} />
  </AdminPage>;
}
