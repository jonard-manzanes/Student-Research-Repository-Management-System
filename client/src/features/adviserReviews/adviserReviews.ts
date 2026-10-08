const ADVISER_API_URL = "http://localhost:5000/api/adviser/manuscripts";

export type AdviserManuscriptRow = {
  id: number;
  title: string;
  student_id: number;
  student_name: string;
  program_name: string | null;
  department_name: string | null;
  current_version: number;
  submitted_at: string | null;
  status: string;
};

export type AdviserReviewDetail = {
  id: number;
  student_id: number;
  title: string;
  abstract: string | null;
  keywords: string | null;
  status: string;
  current_version: number;
  submitted_at: string | null;
  student_first_name: string;
  student_last_name: string;
  student_email: string;
  program_id: number | null;
  department_id: number | null;
  program_name: string | null;
  program_code: string | null;
  department_name: string | null;
  adviser_first_name: string;
  adviser_last_name: string;
  adviser_email: string;
  version_id: number | null;
  version_number: number | null;
  file_name: string | null;
  file_url: string | null;
  version_status: string | null;
  version_created_at: string | null;
  members: Array<{
    id: number;
    first_name: string;
    last_name: string;
    email: string;
    is_lead: number;
  }>;
  versions: Array<{
    id: number;
    version_number: number;
    file_name: string;
    status: string;
    change_summary: string | null;
    created_at: string | null;
  }>;
  similarityReports: Array<{
    id: number;
    similarity_percentage: number | string | null;
    report_file_url: string | null;
    status: string;
    generated_at: string | null;
    created_at: string | null;
  }>;
  reviews: Array<{
    id: number;
    reviewer_role: string;
    reviewer_name: string;
    decision: string;
    remarks: string | null;
    reviewed_at: string | null;
    created_at: string | null;
  }>;
};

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

async function getJson<T>(url: string, token: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error("Could not connect to the backend. Make sure it is running at http://localhost:5000.");
  }

  const result = await parseResponse<T>(response);
  if (!response.ok || !result.success || result.data === undefined) {
    throw new Error(result.message || "The request could not be completed.");
  }
  return result.data;
}

export function getReviewableManuscripts(token: string) {
  return getJson<AdviserManuscriptRow[]>(ADVISER_API_URL, token);
}

export function getReviewableManuscript(token: string, manuscriptId: string) {
  return getJson<AdviserReviewDetail>(`${ADVISER_API_URL}/${encodeURIComponent(manuscriptId)}`, token);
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
  body?: { remarks: string; dueDate: string },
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
    throw new Error("Could not connect to the backend. Make sure it is running at http://localhost:5000.");
  }

  const result = await parseResponse<never>(response);
  if (!response.ok || !result.success) {
    throw new Error(result.message || "The review action could not be completed.");
  }
  return result.message || "Review action completed.";
}

export function approveManuscript(token: string, manuscriptId: number) {
  return postAction(token, manuscriptId, "approve");
}

export function requestManuscriptRevision(
  token: string,
  manuscriptId: number,
  remarks: string,
  dueDate: string,
) {
  return postAction(token, manuscriptId, "request-revision", { remarks, dueDate });
}
