import { notifyAuthSessionExpired } from "../contexts/sessionEvents";
import type {
  ManuscriptSubmissionInput,
  ManuscriptSubmissionResponse,
  SubmissionOptions,
} from "../types/manuscript";

const MANUSCRIPT_API_URL = "http://localhost:5000/api/manuscripts";

function parseSubmissionResponse<T>(
  responseText: string,
): { success: boolean; message: string; data?: T } {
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
): Promise<SubmissionOptions> {
  let response: Response;
  try {
    response = await fetch(`${MANUSCRIPT_API_URL}/options`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error("Could not connect to the backend. Make sure it is running at http://localhost:5000.");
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
        resolve(payload);
        return;
      }

      reject(new Error(payload.message || "Unable to submit manuscript."));
    };

    xhr.onerror = () => {
      reject(new Error("Could not reach the backend. Make sure it is running on http://localhost:5000."));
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
