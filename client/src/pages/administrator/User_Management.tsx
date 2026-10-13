import { useState } from "react";
import { AdminBadge, AdminPage, AdminResultCount, AdminSearch, AdminSelect, AdminTable, ConfirmDialog, type AdminColumn } from "../../components/admin/AdminUI";
import { UserFormModal } from "../../components/admin/UserFormModal";
import { StudentSection } from "../../components/student/StudentUI";
import { HeadPaginationControls, HeadSummary } from "../../components/workspace/HeadUI";
import { Button } from "../../components/ui";
import { adminActions, useAdminData } from "../../hooks/useAdminData";
import { usePagination } from "../../hooks/usePagination";
import { showNotification } from "../../services/notificationService";
import type { AdminUser } from "../../types/admin";
import type { UserRole } from "../../types/User";
import { adminRoleLabels, formatAdminDate, lookupNames, matchesSearch } from "../../utils/adminStats";

const roleOrder: UserRole[] = ["student", "adviser", "department_head", "administrator"];
const emptyFilters = { search: "", role: "", department: "", status: "" };

export default function User_Management() {
  const data = useAdminData();
  const names = lookupNames(data);
  const [filters, setFilters] = useState(emptyFilters);
  const [editing, setEditing] = useState<AdminUser | "new" | null>(null);
  const [statusTarget, setStatusTarget] = useState<AdminUser | null>(null);

  const users = data.users.filter(user =>
    matchesSearch(filters.search, `${user.firstName} ${user.lastName}`, user.email)
    && (!filters.role || user.role === filters.role)
    && (!filters.department || user.departmentId === filters.department)
    && (!filters.status || user.status === filters.status));
  const { pagination, setPage, pageItems } = usePagination(users, 10);
  const setFilter = (key: keyof typeof emptyFilters, value: string) => { setFilters(current => ({ ...current, [key]: value })); setPage(1); };
  const filtered = Object.values(filters).some(Boolean);

  const columns: AdminColumn<AdminUser>[] = [
    { key: "name", header: "Full name", className: "head-manuscript-title admin-cell-title", render: user => <>{user.firstName} {user.lastName}<span className="admin-subtext">{user.email}</span></> },
    { key: "role", header: "Role", className: "admin-cell-nowrap", render: user => adminRoleLabels[user.role] },
    { key: "department", header: "Department", render: user => user.role === "administrator" ? "Administration" : names.department(user.departmentId).replace("Department of ", "") },
    { key: "program", header: "Program", render: user => user.programId ? names.programCode(user.programId) : <span className="admin-cell-muted">Not applicable</span> },
    { key: "status", header: "Status", render: user => <AdminBadge status={user.status} /> },
    { key: "created", header: "Date created", className: "admin-cell-nowrap", render: user => formatAdminDate(user.createdAt) },
    { key: "actions", header: "Actions", className: "head-table-action admin-cell-actions", render: user => <>
      <Button size="sm" variant="quiet" onClick={() => setEditing(user)} aria-label={`Edit ${user.firstName} ${user.lastName}`}>Edit</Button>
      <Button size="sm" variant={user.status === "Active" ? "danger" : "secondary"} onClick={() => setStatusTarget(user)}>{user.status === "Active" ? "Deactivate" : "Activate"}</Button>
    </> },
  ];

  const confirmStatus = () => {
    if (!statusTarget) return;
    const status = statusTarget.status === "Active" ? "Inactive" : "Active";
    adminActions.setUserStatus(statusTarget.id, status);
    showNotification("success", `${statusTarget.firstName} ${statusTarget.lastName} is now ${status.toLowerCase()} (demo only).`);
    setStatusTarget(null);
  };

  return <AdminPage title="User management" description="Accounts, roles, and access status across the repository."
    action={<Button variant="primary" onClick={() => setEditing("new")}>Add user</Button>}>
    <HeadSummary items={roleOrder.map(role => {
      const inRole = data.users.filter(user => user.role === role);
      return { label: adminRoleLabels[role] + "s", value: inRole.length, helper: `${inRole.filter(user => user.status === "Active").length} active` };
    })} />

    <StudentSection title="Accounts">
      <form className="head-controls" role="search" onSubmit={event => event.preventDefault()}>
        <AdminSearch id="users-search" label="Search users" placeholder="Name or email" value={filters.search} onChange={value => setFilter("search", value)} />
        <AdminSelect id="users-role" label="Role" allLabel="All roles" value={filters.role} onChange={value => setFilter("role", value)} options={roleOrder.map(role => ({ value: role, label: adminRoleLabels[role] }))} />
        <AdminSelect id="users-department" label="Department" allLabel="All departments" value={filters.department} onChange={value => setFilter("department", value)} options={data.departments.map(item => ({ value: item.id, label: item.name }))} />
        <AdminSelect id="users-status" label="Status" allLabel="All statuses" value={filters.status} onChange={value => setFilter("status", value)} options={["Active", "Inactive"].map(value => ({ value, label: value }))} />
        {filtered && <Button variant="quiet" onClick={() => { setFilters(emptyFilters); setPage(1); }}>Clear filters</Button>}
      </form>
      <AdminResultCount count={users.length} noun="account" />
      <AdminTable caption="User accounts" columns={columns} rows={pageItems} empty={filtered ? "No accounts match your search or filters." : "No accounts yet."} />
      <HeadPaginationControls pagination={pagination} onPage={setPage} />
    </StudentSection>

    {editing && <UserFormModal key={editing === "new" ? "new" : editing.id} user={editing === "new" ? null : editing}
      users={data.users} departments={data.departments} programs={data.programs} onClose={() => setEditing(null)}
      onSave={input => {
        if (editing === "new") adminActions.addUser(input); else adminActions.updateUser(editing.id, input);
        showNotification("success", `${input.firstName} ${input.lastName} ${editing === "new" ? "added" : "updated"} (demo only).`);
        setEditing(null);
      }} />}

    <ConfirmDialog open={statusTarget !== null} onClose={() => setStatusTarget(null)} onConfirm={confirmStatus}
      danger={statusTarget?.status === "Active"}
      title={statusTarget?.status === "Active" ? "Deactivate account" : "Activate account"}
      confirmLabel={statusTarget?.status === "Active" ? "Deactivate" : "Activate"}
      message={statusTarget && <>{statusTarget.status === "Active" ? "Deactivating" : "Activating"} <strong>{statusTarget.firstName} {statusTarget.lastName}</strong> changes only this demo session. No real account is affected.</>} />
  </AdminPage>;
}
