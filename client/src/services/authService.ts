import { notifyAuthSessionExpired } from "../contexts/sessionEvents";
import { API_ORIGIN } from "../config/api";
import type { AuthUser, LoginInput, RegisterInput } from "../types/User";

const AUTH_API_URL = API_ORIGIN + "/api/auth";

interface AuthResponse {
  success: boolean;
  message: string;
  data?: {
    user?: AuthUser;
    token?: string;
  };
}

async function postAuth<T extends RegisterInput | LoginInput>(
  endpoint: "register" | "login",
  input: T,
): Promise<AuthResponse> {
  let response: Response;
  try {
    response = await fetch(`${AUTH_API_URL}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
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
    throw new Error(result.message || "The request could not be completed.");
  }

  return result;
}

export function register(input: RegisterInput) {
  return postAuth("register", input);
}

export function login(input: LoginInput) {
  return postAuth("login", input);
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
  if (response.status === 401) notifyAuthSessionExpired();
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || "Unable to update academic information.");
}
