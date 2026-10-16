import { API_ORIGIN } from "../config/api";
import { MANUSCRIPTS_CHANGED_EVENT } from "./manuscriptService";
import { notifyAuthSessionExpired } from "../contexts/sessionEvents";
import type { AdviserHistoryQuery, AdviserHistoryList, AdviserHistoryDetail, AdviserAdviseeList, AdviserDashboardData, AdviserManuscriptRow, AdviserReviewDetail } from "../types/adviserReview";

const ADVISER_API_BASE = API_ORIGIN + "/api/adviser";
const ADVISER_API_URL = ADVISER_API_BASE + "/manuscripts";

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data?: T;
};

async function parseResponse<T>(response: Response): Promise<ApiResponse<T>> {
  try {
    return (await response.json()) as ApiResponse<T>;
  } catch {
    throw new Error("The backend returned an unreadable response.");
  }
}

async function getJson<T>(url: string, token: string, signal?: AbortSignal): Promise<T> {
  if (!token) throw new Error("Your session is no longer active. Please sign in again.");
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }, signal, cache: "no-store",
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Could not connect to the backend. Make sure the backend is running and reachable.", { cause: error });
  }

  if (response.status === 401) notifyAuthSessionExpired();
  const result = await parseResponse<T>(response);
  if (!response.ok || !result.success || result.data === undefined) {
    throw new Error(result.message || "The request could not be completed.");
  }
  return result.data;
}

export function getAdviserAdvisees(token: string | null, signal?: AbortSignal) {
  return getJson<AdviserAdviseeList>(ADVISER_API_BASE + "/advisees", token ?? "", signal);
}

export function getAdviserDashboard(token: string | null, signal?: AbortSignal) {
  return getJson<AdviserDashboardData>(ADVISER_API_BASE + "/dashboard", token ?? "", signal);
}

export function getReviewableManuscripts(token: string, signal?: AbortSignal) {
  return getJson<AdviserManuscriptRow[]>(ADVISER_API_URL, token, signal);
}

export function getReviewableManuscript(token: string, manuscriptId: string) {
  return getJson<AdviserReviewDetail>(`${ADVISER_API_URL}/${encodeURIComponent(manuscriptId)}`, token);
}

export async function summarizeAdviserAbstract(token: string, manuscriptId: number, signal?: AbortSignal) {
  if (!token) throw new Error('Your session is no longer active. Please sign in again.');
  let response: Response;
  try {
    response = await fetch(`${ADVISER_API_URL}/${manuscriptId}/abstract-summary`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Could not connect to the backend while summarizing the abstract.', { cause: error });
  }
  if (response.status === 401) notifyAuthSessionExpired();
  const result = await parseResponse<import('../types/adviserReview').AdviserAbstractSummary>(response);
  if (!response.ok || !result.success || !result.data?.summary?.trim()) throw new Error(result.message || 'The AI abstract summary is unavailable.');
  return result.data;
}

export async function getManuscriptPdf(token: string, manuscriptId: number) {
  let response: Response;
  try {
    response = await fetch(`${ADVISER_API_URL}/${manuscriptId}/file`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error("Could not connect to the backend while loading the manuscript PDF.");
  }

  if (response.status === 401) notifyAuthSessionExpired();
  if (!response.ok) {
    const error = await parseResponse<never>(response);
    throw new Error(error.message || "Unable to load the manuscript PDF.");
  }

  return response.blob();
}

async function postAction(
  token: string,
  manuscriptId: number,
  action: "approve" | "request-revision",
  body?: { remarks: string; dueDate?: string },
) {
  let response: Response;
  try {
    response = await fetch(`${ADVISER_API_URL}/${manuscriptId}/${action}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error("Could not connect to the backend. Make sure the backend is running and reachable.");
  }

  const result = await parseResponse<never>(response);
  if (response.status === 401) notifyAuthSessionExpired();
  if (!response.ok || !result.success) {
    throw new Error(result.message || "The review action could not be completed.");
  }
  window.dispatchEvent(new Event(MANUSCRIPTS_CHANGED_EVENT));
  return result.message || "Review action completed.";
}

export function approveManuscript(token: string, manuscriptId: number, remarks = "") {
  return postAction(token, manuscriptId, "approve", { remarks });
}

export function requestManuscriptRevision(
  token: string,
  manuscriptId: number,
  remarks: string,
  dueDate: string,
) {
  return postAction(token, manuscriptId, "request-revision", { remarks, dueDate });
}

export function getAdviserReviewHistory(token: string | null, query: AdviserHistoryQuery, signal?: AbortSignal) {
  const params = new URLSearchParams({ search: query.search, decision: query.decision, sort: query.sort, page: String(query.page), pageSize: String(query.pageSize) });
  return getJson<AdviserHistoryList>(ADVISER_API_BASE + "/reviews?" + params, token ?? "", signal);
}
// Fetch complete timelines before filtering/paginating manuscript groups.
export async function getCompleteAdviserReviewHistory(token: string | null, search: string, signal?: AbortSignal): Promise<AdviserHistoryList> {
  const query: AdviserHistoryQuery = { search, decision: "all", sort: "newest", page: 1, pageSize: 50 };
  const first = await getAdviserReviewHistory(token, query, signal);
  const records = new Map(first.items.map(review => [review.id, review]));
  for (let page = 2; page <= first.pagination.totalPages; page++) {
    signal?.throwIfAborted();
    const result = await getAdviserReviewHistory(token, { ...query, page }, signal);
    for (const review of result.items) records.set(review.id, review);
  }
  const items = [...records.values()];
  return { items, pagination: { page: 1, pageSize: items.length, total: items.length, totalPages: items.length ? 1 : 0 } };
}
export function getHistoricalAdviserReview(token: string | null, id: string, signal?: AbortSignal) {
  return getJson<AdviserHistoryDetail>(ADVISER_API_BASE + "/reviews/" + encodeURIComponent(id), token ?? "", signal);
}
export async function getHistoricalReviewPdf(token: string | null, reviewId: number, signal?: AbortSignal) {
  if (!token) throw new Error("Please sign in again.");
  let response: Response;
  try {
    response = await fetch(ADVISER_API_BASE + "/reviews/" + reviewId + "/file", { headers: { Authorization: `Bearer ${token}` }, signal, cache: "no-store" });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Could not load the reviewed PDF.", { cause: error });
  }
  if (response.status === 401) notifyAuthSessionExpired();
  if (!response.ok) { const result = await parseResponse<never>(response); throw new Error(result.message || "Reviewed PDF unavailable."); }
  return response.blob();
}
