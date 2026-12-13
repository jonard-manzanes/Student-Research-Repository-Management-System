import { getPrivatePdf } from './privatePdfCache';
import { API_ORIGIN } from "../config/api";
import { notifyAuthSessionExpired } from "../contexts/sessionEvents";
import { MANUSCRIPTS_CHANGED_EVENT } from "./manuscriptService";
import type { HeadDashboardData, HeadManuscriptDetail, HeadManuscriptList, HeadNotificationList, HeadProfileData, HeadQuery, HeadReportData } from "../types/headWorkspace";
import type { DepartmentAnalyticsData } from '../types/departmentAnalytics';
import type { ResearchReportData, ResearchReportQuery } from '../types/headReports';

const HEAD_API_URL = API_ORIGIN + "/api/head";
export const HEAD_NOTIFICATIONS_CHANGED_EVENT = "head-notifications-changed";
function queryString(query: HeadQuery | Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => { if (value !== undefined && value !== "") params.set(key, String(value)); });
  return params.toString() ? "?" + params.toString() : "";
}
async function request(path: string, token: string | null, options: RequestInit = {}) {
  if (!token) throw new Error("Your session is no longer active. Please sign in again.");
  let response: Response;
  try { response = await fetch(HEAD_API_URL + path, { ...options, cache: "no-store", headers: { Authorization: "Bearer " + token, ...options.headers } }); }
  catch (failure) {
    if (options.signal?.aborted) throw failure;
    throw new Error("Could not connect to the backend. Please try again.", { cause: failure });
  }
  if (response.status === 401) notifyAuthSessionExpired(response);
  return response;
}
async function json<T>(path: string, token: string | null, options: RequestInit = {}): Promise<T> {
  const response = await request(path, token, options);
  let result: { success: boolean; data?: T; message?: string };
  try { result = await response.json(); } catch { throw new Error("The backend returned an unreadable response."); }
  if (!response.ok || !result.success || result.data === undefined) throw new Error(result.message || "Unable to load department information.");
  return result.data;
}
export const getHeadDashboard = (token: string | null, signal?: AbortSignal) => json<HeadDashboardData>("/dashboard", token, { signal });
export const getHeadProfile = (token: string | null, signal?: AbortSignal) => json<HeadProfileData>("/profile", token, { signal });
export const getHeadManuscripts = (token: string | null, query: HeadQuery, signal?: AbortSignal) => json<HeadManuscriptList>("/manuscripts" + queryString(query), token, { signal });
export const getHeadRepository = (token: string | null, query: HeadQuery, signal?: AbortSignal) => json<HeadManuscriptList>("/repository" + queryString(query), token, { signal });
export const getHeadManuscript = (token: string | null, id: string, repository: boolean, signal?: AbortSignal) => json<HeadManuscriptDetail>((repository ? "/repository/" : "/manuscripts/") + encodeURIComponent(id), token, { signal });
export const getHeadAnalytics = (token: string | null, query: HeadQuery, signal?: AbortSignal) => json<DepartmentAnalyticsData>("/analytics" + queryString(query), token, { signal });
export const setHeadResearchDomain = (token: string | null, id: number, researchDomain: string) =>
  json<{ id: number; research_domain: string | null }>(`/analytics/manuscripts/${id}/domain`, token,
    { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ researchDomain }) });
export const getHeadReports = (token: string | null, query: HeadQuery, signal?: AbortSignal) => json<HeadReportData>("/reports" + queryString(query), token, { signal });
export const generateHeadReport = (token: string | null, query: ResearchReportQuery, signal?: AbortSignal) => json<ResearchReportData>('/reports' + queryString(query), token, { signal });
export const getHeadNotifications = (token: string | null, state: string, page: number, signal?: AbortSignal) => json<HeadNotificationList>("/notifications" + queryString({ state, page, pageSize: 10 }), token, { signal });
export const getHeadManuscriptAnalysis = (token: string | null, id: number, signal?: AbortSignal) =>
  json<import('../types/manuscriptAnalysis').ManuscriptAnalysisStatus>(`/manuscripts/${id}/analysis`, token, { signal });
export const startHeadManuscriptAnalysis = (token: string | null, id: number) =>
  json<import('../types/manuscriptAnalysis').ManuscriptAnalysisStatus>(`/manuscripts/${id}/analysis`, token, { method: 'POST' });
// Approval remarks are optional; revision requests require remarks and a due date.
export async function applyHeadDecision(token: string | null, id: number, currentVersion: number, decision: { revision: true; remarks: string; dueDate: string } | { revision: false; remarks?: string }) {
  const { revision, ...body } = decision;
  const result = await json<{ status: string }>("/manuscripts/" + id + (revision ? "/request-revision" : "/approve"), token,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentVersion, ...body }) });
  window.dispatchEvent(new Event(MANUSCRIPTS_CHANGED_EVENT));
  return result;
}
export async function markHeadNotificationsRead(token: string | null, id?: number) {
  const result = await json<{ updated: number; unreadCount: number }>("/notifications/" + (id !== undefined ? id + "/read" : "read-all"), token, { method: "PATCH" });
  window.dispatchEvent(new Event(HEAD_NOTIFICATIONS_CHANGED_EVENT));
  return result;
}
async function binary(path: string, token: string | null, signal?: AbortSignal) {
  const response = await request(path, token, { signal });
  if (!response.ok) {
    const result = await response.json().catch(() => ({ message: "Unable to download this file." })) as { message?: string };
    throw new Error(result.message || "Unable to download this file.");
  }
  return response.blob();
}
export const getHeadManuscriptPdf = (token: string | null, id: number, versionId?: number, repository = false, signal?: AbortSignal) =>
  getPrivatePdf(HEAD_API_URL + (repository ? "/repository/" : "/manuscripts/") + id + "/file" + queryString({ versionId }), token, signal, versionId, 'id');
// Match the shared PDF loader signature while retaining head repository permissions
// and the exact recorded version ID.
export const getHeadRepositoryPdf = (token: string | null, id: number, signal?: AbortSignal, versionId?: number) =>
  getHeadManuscriptPdf(token, id, versionId, true, signal);
export const getHeadReportExport = (token: string | null, query: ResearchReportQuery, format: "pdf" | "xlsx", signal?: AbortSignal) =>
  binary("/reports/export/" + format + queryString(query), token, signal);

export const getAdviserAccountRequests = (token: string | null, signal?: AbortSignal) => json<import('../types/headWorkspace').AdviserAccountRequest[]>("/adviser-requests", token, { signal });
export const decideAdviserAccount = (token: string | null, id: number, approved: boolean, reason?: string) => json<{ id: number; emailDelivered: boolean }>("/adviser-requests/" + id + (approved ? "/approve" : "/reject"), token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) });
export const removeHeadAdviser = (token: string | null, id: number) => json<{ id: number }>("/advisers/" + id, token, { method: "DELETE" });

// Returns null when the adviser has no photo.
export async function getHeadAdviserPhoto(token: string | null, id: number, signal?: AbortSignal): Promise<Blob | null> {
  const response = await request("/advisers/" + id + "/photo", token, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Unable to load the adviser photo.");
  return response.blob();
}
