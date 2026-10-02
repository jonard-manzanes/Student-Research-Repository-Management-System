import { roles, type Role } from "./roles";

const STORAGE_KEY = "research-repository-user";

export type AuthUser = {
  name: string;
  email: string;
  roleId: Role["id"];
};

export const mockAccounts: Array<AuthUser & { password: string }> = [
  {
    name: "Jordan Lee",
    email: "student@research.edu",
    password: "Student123!",
    roleId: "student",
  },
  {
    name: "Alex Morgan",
    email: "administrator@research.edu",
    password: "Admin123!",
    roleId: "administrator",
  },
  {
    name: "Taylor Chen",
    email: "adviser@research.edu",
    password: "Adviser123!",
    roleId: "adviser",
  },
  {
    name: "Sam Rivera",
    email: "librarian@research.edu",
    password: "Library123!",
    roleId: "librarian",
  },
  {
    name: "Casey Patel",
    email: "coordinator@research.edu",
    password: "Coordinator123!",
    roleId: "coordinator",
  },
];

export function authenticate(email: string, password: string): AuthUser | null {
  const account = mockAccounts.find(
    (candidate) =>
      candidate.email.toLowerCase() === email.trim().toLowerCase() &&
      candidate.password === password,
  );

  if (!account) return null;
  const { name, roleId } = account;
  return { name, email: account.email, roleId };
}

export function getStoredUser(): AuthUser | null {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "null",
    );
    if (typeof value !== "object" || value === null) return null;

    const user = value as Partial<AuthUser>;
    const validRole = roles.some((role) => role.id === user.roleId);
    if (
      typeof user.name !== "string" ||
      typeof user.email !== "string" ||
      !validRole
    ) {
      return null;
    }

    return user as AuthUser;
  } catch {
    return null;
  }
}

export function saveUser(user: AuthUser) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
}

export function clearUser() {
  localStorage.removeItem(STORAGE_KEY);
}
