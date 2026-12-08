import { API_ORIGIN } from "../config/api";
import { notifyAuthSessionExpired } from "../contexts/sessionEvents";
import { MANUSCRIPTS_CHANGED_EVENT } from "./manuscriptService";

export async function extendRevisionDeadline(token: string | null, role: "adviser" | "department_head", manuscriptId: number, revisionId: number, currentVersion: number, dueDate: string) {
  if (!token) throw new Error("Your session is no longer active. Please sign in again.");
  const response = await fetch(`${API_ORIGIN}/api/${role === "adviser" ? "adviser" : "head"}/manuscripts/${manuscriptId}/extend-deadline`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ revisionId, currentVersion, dueDate }),
  });
  if (response.status === 401) notifyAuthSessionExpired(response);
  const result = await response.json() as { success: boolean; message?: string; data?: { due_date: string } };
  if (!response.ok || !result.success || !result.data) throw new Error(result.message || "Unable to extend the deadline.");
  window.dispatchEvent(new Event(MANUSCRIPTS_CHANGED_EVENT));
  return result.data.due_date;
}
