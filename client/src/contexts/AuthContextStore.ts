import { createContext } from "react";
import type { AuthUser, UserRole } from "../types/User";

export type AuthContextValue = {
  user: AuthUser | null;
  role: UserRole | null;
  token: string | null;
  isAuthenticated: boolean;
  signIn: (token: string, user: AuthUser) => void;
  signOut: () => void;
};

export const AuthContext = createContext<AuthContextValue | null>(null);
