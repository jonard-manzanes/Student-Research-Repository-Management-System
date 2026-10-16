import { API_ORIGIN } from "../config/api";
import { notifyAuthSessionExpired } from "../contexts/sessionEvents";
import type {
  ManuscriptSubmissionInput,
  ManuscriptSubmissionResponse,
  SubmissionOptions,
  KeywordSuggestionInput,
  KeywordSuggestionResult,
  ManuscriptSuggestionInput,
  AbstractSuggestionResult,
} from "../types/manuscript";
import type { ManuscriptRevisionInput, ManuscriptRevisionResult, ManuscriptListQuery, StudentDashboardData, StudentManuscriptDetail, StudentManuscriptList } from "../types/studentManuscript";

const MANUSCRIPT_API_URL = API_ORIGIN + "/api/manuscripts";
export function extractManuscriptMetadata(pdf: File, token: string, signal?: AbortSignal) {
  return requestManuscriptSuggestion<import('../types/pdfExtraction').PdfExtractionResult>(
    '/extract-metadata', { title: '', pdf }, token, signal,
  );
}
export class ManuscriptDuplicateError extends Error {
  readonly details: import('../types/manuscript').DuplicateSubmissionFeedback;
  constructor(details: import('../types/manuscript').DuplicateSubmissionFeedback) {
    super(details.message);
    this.details = details;
    this.name = 'ManuscriptDuplicateError';
  }
}
async function requestManuscriptSuggestion<T>(path: string, input: ManuscriptSuggestionInput, token: string, signal?: AbortSignal): Promise<T> {
  if (!token) throw new Error("Please sign in again.");
  const body = new FormData();
  body.append("title", input.title);
  body.append("abstract", input.abstract || "");
  if (input.manuscriptId) body.append("manuscriptId", String(input.manuscriptId));
  if (input.pdf) body.append("pdf", input.pdf, input.pdf.name);
  let response: Response;
  try {
    response = await fetch(MANUSCRIPT_API_URL + path, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body, signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Could not connect to the backend. Please try again.", { cause: error });
  }
  if (response.status === 401) notifyAuthSessionExpired();
  const result = parseSubmissionResponse<T>(await response.text());
  if (!response.ok || !result.success || !result.data) throw new Error(result.message || "Unable to generate manuscript suggestions.");
  return result.data;
}
export function suggestManuscriptKeywords(input: KeywordSuggestionInput, token: string, signal?: AbortSignal): Promise<KeywordSuggestionResult> {
  return requestManuscriptSuggestion("/keyword-suggestions", input, token, signal);
}
export async function suggestManuscriptAbstract(input: ManuscriptSuggestionInput, token: string, signal?: AbortSignal): Promise<AbstractSuggestionResult> {
  const result = await requestManuscriptSuggestion<AbstractSuggestionResult>("/abstract-suggestions", input, token, signal);
  if (typeof result.summary !== "string" || !result.summary.trim() || typeof result.incomplete !== "boolean") {
    throw new Error("The backend returned an unreadable summary. Please try again.");
  }
  return result;
}
export const MANUSCRIPTS_CHANGED_EVENT = "manuscripts-changed";

async function getStudentData<T>(path: string, token: string | null, signal?: AbortSignal): Promise<T> {
  if (!token) throw new Error("Your session is no longer active. Please sign in again.");
  let response: Response;
  try {
    response = await fetch(MANUSCRIPT_API_URL + path, {
      headers: { Authorization: `Bearer ${token}` }, signal, cache: "no-store",
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Could not connect to the backend. Please try again.", { cause: error });
  }
  if (response.status === 401) notifyAuthSessionExpired();
  const result = parseSubmissionResponse<T>(await response.text());
  if (!response.ok || !result.success || result.data === undefined) {
    throw new Error(result.message || "Unable to load manuscript data.");
  }
  return result.data;
}

export function getStudentDashboard(token: string | null, signal?: AbortSignal) {
  return getStudentData<StudentDashboardData>("/dashboard", token, signal);
}
export function getStudentManuscripts(token: string | null, query: ManuscriptListQuery, signal?: AbortSignal) {
  const params = new URLSearchParams({ search: query.search, status: query.status, sort: query.sort, page: String(query.page), pageSize: String(query.pageSize) });
  return getStudentData<StudentManuscriptList>("?" + params.toString(), token, signal);
}
export function getStudentManuscript(token: string | null, id: string, signal?: AbortSignal) {
  return getStudentData<StudentManuscriptDetail>("/" + encodeURIComponent(id), token, signal);
}
export function getStudentManuscriptQr(token: string | null, id: number, signal?: AbortSignal) {
  return getStudentData<import('../types/verification').StudentVerificationQr>(`/${id}/qr`, token, signal);
}
export async function getStudentManuscriptPdf(token: string | null, id: number, signal?: AbortSignal) {
  if (!token) throw new Error("Please sign in again.");
  let response: Response;
  try {
    response = await fetch(`${MANUSCRIPT_API_URL}/${id}/file`, { headers: { Authorization: `Bearer ${token}` }, signal, cache: "no-store" });
  } catch (failure) {
    if (signal?.aborted) throw failure;
    throw new Error("Could not connect to the backend while loading the PDF.", { cause: failure });
  }
  if (response.status === 401) notifyAuthSessionExpired();
  if (!response.ok) {
    const result = parseSubmissionResponse<never>(await response.text());
    throw new Error(result.message || "Unable to download the PDF.");
  }
  return response.blob();
}

function parseSubmissionResponse<T>(
  responseText: string,
): { success: boolean; message: string; data?: T; code?: string; title?: string; accessMessage?: string; existingManuscriptId?: number } {
  try {
    return JSON.parse(responseText) as { success: boolean; message: string; data?: T };
  } catch {
    return {
      success: false,
      message: "The backend returned an unreadable response. Please try again.",
    };
  }
}

export async function getManuscriptSubmissionOptions(
  token: string,
  signal?: AbortSignal,
): Promise<SubmissionOptions> {
  let response: Response;
  try {
    response = await fetch(`${MANUSCRIPT_API_URL}/options`, {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
  } catch {
    throw new Error("Could not connect to the backend. Make sure the backend is running and reachable.");
  }

  const result = parseSubmissionResponse<SubmissionOptions>(await response.text());
  if (response.status === 401) notifyAuthSessionExpired();
  if (!response.ok || !result.success || !result.data) {
    throw new Error(result.message || "Unable to load manuscript submission options.");
  }

  return result.data;
}

async function saveManuscript(
  input: ManuscriptSubmissionInput,
  token: string,
  endpoint: "drafts" | "",
  onProgress?: (percent: number) => void,
): Promise<ManuscriptSubmissionResponse> {
  if (!token) {
    throw new Error("Your session is no longer active. Please sign in again.");
  }

  const formData = new FormData();
  formData.append("title", input.title.trim());

  if (input.abstract && input.abstract.trim()) {
    formData.append("abstract", input.abstract.trim());
  }

  if (input.keywords && input.keywords.length > 0) {
    formData.append("keywords", JSON.stringify(input.keywords));
  }

  formData.append("authorIds", JSON.stringify(input.authorIds ?? []));
  if (input.programId) formData.append("programId", String(input.programId));
  if (input.departmentId) formData.append("departmentId", String(input.departmentId));
  if (input.adviserId) formData.append("adviserId", String(input.adviserId));
  if (input.manuscriptId) formData.append("manuscriptId", String(input.manuscriptId));
  if (input.pdf) formData.append("pdf", input.pdf, input.pdf.name);
  if (input.acknowledgePossibleDuplicate) formData.append('acknowledgePossibleDuplicate', 'true');

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${MANUSCRIPT_API_URL}${endpoint ? `/${endpoint}` : ""}`, true);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress(percent);
      }
    };

    xhr.onload = () => {
      const payload = parseSubmissionResponse<ManuscriptSubmissionResponse["data"]>(xhr.responseText);
      if (xhr.status === 401) notifyAuthSessionExpired();
      if (xhr.status >= 200 && xhr.status < 300 && payload.success) {
        window.dispatchEvent(new Event(MANUSCRIPTS_CHANGED_EVENT));
        resolve(payload);
        return;
      }

      if (payload.code === 'MANUSCRIPT_ALREADY_SUBMITTED' || payload.code === 'POSSIBLE_DUPLICATE_MANUSCRIPT') {
        reject(new ManuscriptDuplicateError({code:payload.code,title:payload.title || 'Duplicate manuscript',message:payload.message,accessMessage:payload.accessMessage,existingManuscriptId:payload.existingManuscriptId}));
      } else reject(new Error(payload.message || "Unable to submit manuscript."));
    };

    xhr.onerror = () => {
      reject(new Error("Could not reach the backend. Make sure the backend is running and reachable."));
    };

    xhr.onabort = () => {
      reject(new Error("The manuscript upload was interrupted."));
    };

    xhr.send(formData);
  });
}

export function submitManuscript(
  input: ManuscriptSubmissionInput,
  token: string,
  onProgress?: (percent: number) => void,
) {
  return saveManuscript(input, token, "", onProgress);
}

export function saveManuscriptDraft(
  input: ManuscriptSubmissionInput,
  token: string,
  onProgress?: (percent: number) => void,
) {
  return saveManuscript(input, token, "drafts", onProgress);
}

export async function submitManuscriptRevision(token: string | null, id: number, input: ManuscriptRevisionInput): Promise<ManuscriptRevisionResult> {
  if (!token) throw new Error("Your session is no longer active. Please sign in again.");
  const body = new FormData();
  body.append("pdf", input.pdf, input.pdf.name);
  body.append("response", input.response.trim());
  body.append("revisionId", String(input.revisionId));
  body.append("currentVersion", String(input.currentVersion));
  let response: Response;
  try {
    response = await fetch(MANUSCRIPT_API_URL + "/" + id + "/revisions", {
      method: "POST", headers: { Authorization: "Bearer " + token }, body,
    });
  } catch (failure) {
    throw new Error("Could not connect to the backend. Refresh to check whether your revision was received before retrying.", { cause: failure });
  }
  if (response.status === 401) notifyAuthSessionExpired();
  const result = parseSubmissionResponse<ManuscriptRevisionResult>(await response.text());
  if (!response.ok || !result.success || !result.data) throw new Error(result.message || "Unable to submit revision.");
  window.dispatchEvent(new Event(MANUSCRIPTS_CHANGED_EVENT));
  return result.data;
}
