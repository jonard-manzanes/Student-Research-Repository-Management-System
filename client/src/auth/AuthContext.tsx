import {
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AuthUser } from "../features/auth/auth";
import { getUserRole } from "./roles";
import { AuthContext, type AuthContextValue } from "./AuthContextStore";

type AuthSession = {
  token: string;
  user: AuthUser;
};

function isAuthUser(value: unknown): value is AuthUser {
  if (typeof value !== "object" || value === null) return false;

  const user = value as Record<string, unknown>;
  return (
    typeof user.id === "number" &&
    typeof user.first_name === "string" &&
    typeof user.last_name === "string" &&
    typeof user.email === "string" &&
    typeof user.role === "string" &&
    getUserRole(user.role) !== null &&
    user.is_active === true
  );
}

function readStoredSession(): AuthSession | null {
  try {
    const token = window.localStorage.getItem("authToken");
    const storedUser = window.localStorage.getItem("authUser");
    if (!token || !storedUser) return null;

    const parsedUser: unknown = JSON.parse(storedUser);
    return isAuthUser(parsedUser) ? { token, user: parsedUser } : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(readStoredSession);

  function signIn(token: string, user: AuthUser) {
    if (!token || !getUserRole(user.role) || !user.is_active) {
      throw new Error("A valid access token and active account are required to sign in.");
    }

    try {
      window.localStorage.setItem("authToken", token);
      window.localStorage.setItem("authUser", JSON.stringify(user));
    } catch {
      throw new Error("Sign-in succeeded, but this browser could not save your session.");
    }

    setSession({ token, user });
  }

  function signOut() {
    try {
      window.localStorage.removeItem("authToken");
      window.localStorage.removeItem("authUser");
    } catch {
      throw new Error("Unable to clear the saved session from this browser.");
    }
    setSession(null);
  }

  const value = useMemo<AuthContextValue>(() => ({
    user: session?.user ?? null,
    role: session ? getUserRole(session.user.role) : null,
    token: session?.token ?? null,
    isAuthenticated: session !== null,
    signIn,
    signOut,
  }), [session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
