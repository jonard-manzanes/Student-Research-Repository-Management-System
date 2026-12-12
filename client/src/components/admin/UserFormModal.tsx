import './admin-modal-layout.css';
import { useState, type FormEvent } from "react";
import { Eye, EyeOff, UserPlus } from "lucide-react";
import { Button, Modal } from "../ui";
import type { AdminDepartment, AdminProgram, AdminUser } from "../../types/admin";
import type { UserRole } from "../../types/User";
import type { AdminUserSaveInput as AdminUserInput } from "../../services/adminUserService";
import { adminRoleLabels } from "../../utils/adminStats";
import { validateUserInput } from "../../utils/adminForms";

const roles: UserRole[] = ["student", "adviser", "department_head", "administrator", "library_staff"];
const emptyUser: AdminUserInput = { firstName: "", middleInitial: "", lastName: "", email: "", role: "student", departmentId: null, programId: null, status: "Active" };

/** Add/Edit account form. Mount it with a `key` per user so the form starts from that record. */
export function UserFormModal({ user, users, departments, programs, onSave, onClose }: {
  user: AdminUser | null; users: AdminUser[]; departments: AdminDepartment[]; programs: AdminProgram[];
  onSave: (input: AdminUserInput) => Promise<void>; onClose: () => void;
}) {
  const [form, setForm] = useState<AdminUserInput>(() => user ? { ...user } : emptyUser);
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = <K extends keyof AdminUserInput>(key: K, value: AdminUserInput[K]) => setForm(current => {
    const next = { ...current, [key]: value };
    if (key === "role" && (value === "administrator" || value === "library_staff")) next.departmentId = null;
    if ((key === "role" && value !== "student") || key === "departmentId") next.programId = null;
    return next;
  });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const input = { ...form, firstName: form.firstName.trim(), middleInitial: form.middleInitial?.trim() ?? "", lastName: form.lastName.trim(), email: form.email.trim().toLowerCase() };
    const problem = validateUserInput(input, users, user?.id);
    if (problem) { setError(problem); return; }
    if (saving) return;
    if (!user && !input.password) { setError("Enter an initial password."); return; }
    setSaving(true);
    try { await onSave(input); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to save account."); }
    finally { setSaving(false); }
  };
  const departmentPrograms = programs.filter(program => program.departmentId === form.departmentId);

  return <Modal open closeIcon title={user ? "Edit user" : "Add user"} onClose={() => { if (!saving) onClose(); }} className="admin-modal admin-user-modal"
    footer={<><Button disabled={saving} onClick={onClose}>Cancel</Button><Button disabled={saving} variant="primary" type="submit" form="admin-user-form">{!user && <UserPlus size={16} aria-hidden="true" />}{user ? "Save changes" : "Add User"}</Button></>}>
    <form id="admin-user-form" className="admin-form-grid admin-user-form-grid" onSubmit={submit} noValidate>
      <fieldset className="admin-form-section admin-user-identity" disabled={saving}><legend>Personal information</legend>
      <div className="submit-field user-name-first"><label htmlFor="user-first">First name</label>
        <input id="user-first" value={form.firstName} onChange={event => update("firstName", event.target.value)} /></div>
      <div className="submit-field user-name-middle"><label htmlFor="user-middle">Middle initial</label>
        <input id="user-middle" maxLength={10} value={form.middleInitial ?? ""} onChange={event => update("middleInitial", event.target.value)} /></div>
      <div className="submit-field user-name-last"><label htmlFor="user-last">Last name</label>
        <input id="user-last" value={form.lastName} onChange={event => update("lastName", event.target.value)} /></div>
      <div className="submit-field submit-field-full"><label htmlFor="user-email">Email</label>
        <input id="user-email" type="email" placeholder="juan.delacruz@evsu.edu.ph" value={form.email} onChange={event => update("email", event.target.value)} /></div>
      </fieldset>
      <fieldset className="admin-form-section" disabled={saving}><legend>Account access</legend>
      <div className="submit-field submit-field-full"><label htmlFor="user-password">{user ? "New password (leave blank to keep current)" : "Initial password"}</label>
        <div className="admin-password-field">
          <input id="user-password" type={showPassword ? "text" : "password"} autoComplete="new-password" value={form.password ?? ""} onChange={event => update("password", event.target.value)} />
          <button type="button" className="admin-password-toggle" disabled={saving} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} aria-controls="user-password" onClick={() => setShowPassword(current => !current)}>
            {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div></div>
      <div className="submit-field"><label htmlFor="user-role">Role</label>
        <select id="user-role" value={form.role} onChange={event => update("role", event.target.value as UserRole)}>
          {roles.map(role => <option key={role} value={role}>{adminRoleLabels[role]}</option>)}
        </select></div>
      <div className="submit-field"><label htmlFor="user-status">Account status</label>
        <select id="user-status" value={form.status} onChange={event => update("status", event.target.value as AdminUser["status"])}>
          <option>Active</option><option>Inactive</option>
        </select></div>
      </fieldset>
      <fieldset className="admin-form-section" disabled={saving}><legend>Academic unit</legend>
      <div className="submit-field"><label htmlFor="user-department">Department</label>
        <select id="user-department" value={form.departmentId ?? ""} disabled={form.role === "administrator" || form.role === "library_staff"} onChange={event => update("departmentId", event.target.value || null)}>
          <option value="">{form.role === "administrator" || form.role === "library_staff" ? "Not applicable" : "Select department"}</option>
          {departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
        </select></div>
      <div className="submit-field"><label htmlFor="user-program">Program</label>
        <select id="user-program" value={form.programId ?? ""} disabled={form.role !== "student" || !form.departmentId} onChange={event => update("programId", event.target.value || null)}>
          <option value="">{form.role !== "student" ? "Not applicable" : "Select program"}</option>
          {departmentPrograms.map(program => <option key={program.id} value={program.id}>{program.name}</option>)}
        </select></div>
      </fieldset>
      {error && <p className="admin-form-error submit-field-full" role="alert">{error}</p>}
    </form>
  </Modal>;
}
