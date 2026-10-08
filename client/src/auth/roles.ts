import type { UserRole } from "../types/User";

export type { UserRole } from "../types/User";

export function getUserRole(role: string | null | undefined): UserRole | null {
  const normalizedRole = role?.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");

  if (normalizedRole === "student") return "student";
  if (normalizedRole === "adviser" || normalizedRole === "advisor") return "adviser";
  if (normalizedRole === "admin" || normalizedRole === "administrator") {
    return "administrator";
  }
  if (normalizedRole === "department head" || normalizedRole === "head") {
    return "department_head";
  }

  return null;
}

export function getRoleHomePath(role: string | null | undefined): string {
  const userRole = getUserRole(role);
  if (userRole === "student") return "/student";
  if (userRole === "adviser") return "/adviser";
  if (userRole === "department_head") return "/head";
  if (userRole === "administrator") return "/admin";
  return "/login";
}
