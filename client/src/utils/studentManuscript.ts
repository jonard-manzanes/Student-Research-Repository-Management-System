import type { ManuscriptStatus } from "../types/studentManuscript";

export const manuscriptStatusLabels: Record<ManuscriptStatus, string> = {
  draft: "Draft", submitted: "Submitted", under_adviser_review: "Adviser review",
  revision_required: "Adviser revision required", adviser_approved: "Adviser approved",
  under_department_head_review: "Department head review",
  department_head_revision_required: "Department head revision required",
  approved: "Approved", archived: "Archived", rejected: "Rejected",
};
export function manuscriptStatusTone(status: ManuscriptStatus) {
  if (status === "approved") return "approved";
  if (["revision_required", "department_head_revision_required", "rejected"].includes(status)) return "needs-attention";
  if (["submitted", "under_adviser_review", "adviser_approved", "under_department_head_review"].includes(status)) return "in-review";
  return "draft";
}
export function formatManuscriptDate(value: string | null) {
  if (!value) return "Not yet recorded";
  // DATE columns represent a calendar date, not a UTC instant.
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + "T00:00:00" : value);
  return Number.isNaN(date.getTime()) ? "Not yet recorded" : new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(date);
}

// Compact card presentation; workflow values and detailed labels stay unchanged.
export const manuscriptCardStatusLabels: Record<ManuscriptStatus, string> = {
  draft: "Draft", submitted: "Submitted", under_adviser_review: "In review",
  revision_required: "For revision", adviser_approved: "In review",
  under_department_head_review: "In review", department_head_revision_required: "For revision",
  approved: "Approved", archived: "Archived", rejected: "Rejected",
};
export const manuscriptReviewStages: Record<ManuscriptStatus, string> = {
  draft: "Not submitted", submitted: "Awaiting review", under_adviser_review: "Adviser",
  revision_required: "Adviser revisions", adviser_approved: "Awaiting department head",
  under_department_head_review: "Department head", department_head_revision_required: "Department head revisions",
  approved: "Review complete", archived: "Review complete", rejected: "Review closed",
};
