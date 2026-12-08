import { notifyAuthSessionExpired } from "../contexts/sessionEvents";
import { API_ORIGIN } from "../config/api";
import { AUTO_LOGOUT_ENABLED } from "../config/auth";
import type { AuthUser, LoginInput, RegisterInput, AdviserRegisterInput, FacultyRegisterInput } from "../types/User";

const AUTH_API_URL = API_ORIGIN + "/api/auth";

/** Backend auth failure; `code` is set for errors the UI handles specially (e.g. EMAIL_NOT_VERIFIED). */
export class AuthRequestError extends Error {
  readonly code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.name = "AuthRequestError";
    this.code = code;
  }
}

interface AuthResponse {
  success: boolean;
  message: string;
  code?: string;
  data?: {
    user?: AuthUser;
    token?: string;
    challenge_token?: string;
    expires_in_minutes?: number;
    verification_required?: boolean;
  };
}

async function postAuth(
  endpoint: "register" | "login" | "login/code" | "login/verify-code" | "forgot-password" | "reset-password" | "verify-email" | "resend-verification",
  input: FacultyRegisterInput | RegisterInput | LoginInput | { email: string } | { token: string; password?: string } | { challenge_token: string; code: string },
): Promise<AuthResponse> {
  let response: Response;
  try {
    response = await fetch(`${AUTH_API_URL}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(endpoint === "login" || endpoint === "login/verify-code"
        ? { ...input, auto_logout: AUTO_LOGOUT_ENABLED }
        : input),
    });
  } catch {
    throw new Error(
      "Could not connect to the backend. Make sure the backend is running and reachable.",
    );
  }

  let result: AuthResponse;
  try {
    result = (await response.json()) as AuthResponse;
  } catch {
    throw new Error("The backend returned an unreadable response. Please try again.");
  }

  if (!response.ok || !result.success) {
    throw new AuthRequestError(result.message || "The request could not be completed.", result.code);
  }

  return result;
}

export function register(input: RegisterInput) {
  return postAuth("register", input);
}

export function login(input: LoginInput) {
  return postAuth("login", input);
}

export function requestLoginCode(input: LoginInput) {
  return postAuth("login/code", input);
}

export function verifyLoginCode(challengeToken: string, code: string) {
  return postAuth("login/verify-code", { challenge_token: challengeToken, code });
}

export function requestPasswordReset(email: string) {
  return postAuth("forgot-password", { email: email.trim() });
}

export function verifyEmail(token: string) {
  return postAuth("verify-email", { token });
}

export function resendVerification(email: string) {
  return postAuth("resend-verification", { email: email.trim() });
}

export function resetPassword(token: string, password: string) {
  return postAuth("reset-password", { token, password });
}
export type AcademicOptions = Pick<import("../types/manuscript").SubmissionOptions, "departments" | "programs">;
export async function getAcademicOptions(signal?: AbortSignal): Promise<AcademicOptions> {
  const response = await fetch(AUTH_API_URL + "/academic-options", { signal });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || "Unable to load academic options.");
  return result.data;
}
export async function updateAcademicProfile(token: string, departmentId: number, programId: number): Promise<void> {
  const response = await fetch(AUTH_API_URL + "/me/academic", {
    method: "PATCH", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ department_id: departmentId, program_id: programId }),
  });
  if (response.status === 401) notifyAuthSessionExpired(response);
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || "Unable to update academic information.");
}

export function registerFaculty(input: FacultyRegisterInput) {
  return postAuth("register", input);
}

export function registerAdviser(input: AdviserRegisterInput) {
  return postAuth("register", { ...input, role: "adviser" });
}
