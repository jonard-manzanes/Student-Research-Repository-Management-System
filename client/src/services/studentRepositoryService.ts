import { API_ORIGIN } from "../config/api";
import { notifyAuthSessionExpired } from "../contexts/sessionEvents";
import type { StudentRepositoryList, StudentRepositoryQuery, StudentRepositoryRecord } from "../types/studentRepository";
const BASE = API_ORIGIN + "/api/student/repository";
async function read(path: string, token: string | null, signal?: AbortSignal) {
  if (!token) throw new Error("Your session is no longer active. Please sign in again.");
  let response: Response;
  try { response = await fetch(BASE + path, { headers: { Authorization: "Bearer " + token }, signal, cache: "no-store" }); }
  catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Could not connect to the backend. Please try again.", { cause: error });
  }
  if (response.status === 401) notifyAuthSessionExpired();
  return response;
}
async function json<T>(path: string, token: string | null, signal?: AbortSignal): Promise<T> {
  const response = await read(path, token, signal);
  let result: { success: boolean; data?: T; message?: string };
  try { result = await response.json(); }
  catch { throw new Error("The backend returned an unreadable response."); }
  if (!response.ok || !result.success || result.data === undefined) throw new Error(result.message || "Could not load the research repository.");
  return result.data;
}
export function getStudentRepository(token: string | null, query: StudentRepositoryQuery, signal?: AbortSignal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== "") params.set(key, String(value));
  return json<StudentRepositoryList>("?" + params, token, signal);
}
export const getStudentRepositoryRecord = (token: string | null, id: string, signal?: AbortSignal) =>
  json<StudentRepositoryRecord>("/" + encodeURIComponent(id), token, signal);
export async function getStudentRepositoryPdf(token: string | null, id: number, signal?: AbortSignal) {
  const response = await read("/" + id + "/file", token, signal);
  if (!response.ok) {
    let message = "The repository PDF is unavailable.";
    try { message = (await response.json()).message || message; } catch { /* Keep the readable fallback. */ }
    throw new Error(message);
  }
  return response.blob();
}
