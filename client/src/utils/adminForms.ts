import type { AdminUser } from "../types/admin";
import type { AdminUserInput } from "../data/mock/admin/store";

export const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/** Returns the first problem with an Add/Edit User form, or null when it can be saved. */
export function validateUserInput(input: AdminUserInput, users: AdminUser[], editingId?: string) {
  if (!input.firstName.trim() || !input.lastName.trim()) return "Enter the first and last name.";
  if (!isValidEmail(input.email)) return "Enter a valid email address.";
  if (users.some(user => user.id !== editingId && user.email.toLowerCase() === input.email.trim().toLowerCase())) return "Another account already uses this email address.";
  if (input.role !== "administrator" && !input.departmentId) return "Select a department for this role.";
  if (input.role === "student" && !input.programId) return "Select the student's program.";
  return null;
}
