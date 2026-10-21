import { clearPrivatePdfCache } from '../services/privatePdfCache';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AuthUser } from "../types/User";
import { getUserRole } from "../auth/roles";
import { AuthContext, type AuthContextValue } from "./AuthContextStore";
import { AUTH_SESSION_EXPIRED_EVENT } from "./sessionEvents";
import { AUTO_LOGOUT_ENABLED } from "../config/auth";
import { markPresenceOffline, PRESENCE_HEARTBEAT_MS, sendPresenceHeartbeat } from "../services/presenceService";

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

function getTokenExpiration(token: string): number | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;

    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded: unknown = JSON.parse(window.atob(base64));
    if (
      typeof decoded !== "object" ||
      decoded === null ||
      !("exp" in decoded) ||
      typeof decoded.exp !== "number"
    ) {
      return null;
    }

    return decoded.exp * 1000;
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

    clearPrivatePdfCache();
    setSession({ token, user });
  }

  const signOut = useCallback(() => {
    clearPrivatePdfCache();
    try {
      if (session?.token) void markPresenceOffline(session.token);
    } catch { /* Presence is best-effort. */ }
    try {
      if (window.localStorage.getItem("authToken") === session?.token) {
        window.localStorage.removeItem("authToken");
        window.localStorage.removeItem("authUser");
      }
    } catch {
      setSession(null);
      throw new Error("Unable to clear the saved session from this browser.");
    }
    setSession(null);
  }, [session]);

  // Tabs sharing a browser token share its login/logout state. Closing a tab
  // does not revoke the token; another tab may still be sending heartbeats.
  useEffect(() => {
    const syncSession = (event: StorageEvent) => {
      if (event.key === "authToken" || event.key === "authUser" || event.key === null) setSession(readStoredSession());
    };
    window.addEventListener("storage", syncSession);
    return () => window.removeEventListener("storage", syncSession);
  }, []);

  // While signed in, check in so others see this user as online; stops on sign-out or expiry.
  const sessionToken = session?.token;
  useEffect(() => {
    if (!sessionToken) return;
    const controller = new AbortController();
    void sendPresenceHeartbeat(sessionToken, controller.signal);
    const timer = window.setInterval(() => void sendPresenceHeartbeat(sessionToken, controller.signal), PRESENCE_HEARTBEAT_MS);
    const resume = () => { if (document.visibilityState === "visible") void sendPresenceHeartbeat(sessionToken, controller.signal); };
    document.addEventListener("visibilitychange", resume);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange", resume); };
  }, [sessionToken]);

  useEffect(() => {
    window.addEventListener(AUTH_SESSION_EXPIRED_EVENT, signOut);
    return () => window.removeEventListener(AUTH_SESSION_EXPIRED_EVENT, signOut);
  }, [signOut]);

  useEffect(() => {
    if (!session || !AUTO_LOGOUT_ENABLED) return;

    const expiration = getTokenExpiration(session.token);
    if (expiration === null) {
      const timeout = window.setTimeout(signOut, 0);
      return () => window.clearTimeout(timeout);
    }

    const expireIfNeeded = () => {
      if (Date.now() >= expiration) signOut();
    };
    const timeout = window.setTimeout(expireIfNeeded, Math.max(0, expiration - Date.now()));
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") expireIfNeeded();
    };

    window.addEventListener("focus", expireIfNeeded);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("focus", expireIfNeeded);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [session, signOut]);

  const value = useMemo<AuthContextValue>(() => ({
    user: session?.user ?? null,
    role: session ? getUserRole(session.user.role) : null,
    token: session?.token ?? null,
    isAuthenticated: session !== null,
    signIn,
    signOut,
  }), [session, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
