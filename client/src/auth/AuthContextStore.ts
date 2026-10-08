import { createContext } from "react";
import type { AuthUser } from "../features/auth/auth";
import type { UserRole } from "./roles";

export type AuthContextValue = {
  user: AuthUser | null;
  role: UserRole | null;
  token: string | null;
  isAuthenticated: boolean;
  signIn: (token: string, user: AuthUser) => void;
  signOut: () => void;
};

export const AuthContext = createContext<AuthContextValue | null>(null);
