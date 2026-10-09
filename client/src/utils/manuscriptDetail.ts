import type { ManuscriptFeedbackEntry, ManuscriptProgressStep, StudentManuscriptDetail } from "../types/studentManuscript";

export function getManuscriptProgress(data: StudentManuscriptDetail): ManuscriptProgressStep[] {
  const currentStages: Partial<Record<StudentManuscriptDetail["status"], number>> = {
    submitted: 0, under_adviser_review: 1, revision_required: 1,
    adviser_approved: 2, under_department_head_review: 2, department_head_revision_required: 2,
    approved: 3,
  };
  let current = currentStages[data.status];
  const currentReviews = data.reviews.filter(review => review.version_number === data.current_version);
  if (data.status === "rejected") {
    const rejection = currentReviews.find(review => review.decision === "rejected");
    if (rejection) current = rejection.reviewer_role === "adviser" ? 1 : 2;
  }
  const fullyApproved = data.status === "approved" || data.status === "archived";
  const completed = [
    data.status !== "draft" && (Boolean(data.submitted_at) || current !== undefined || fullyApproved),
    fullyApproved || (current !== undefined && current > 1) || currentReviews.some(review => review.reviewer_role === "adviser" && review.decision === "approved"),
    fullyApproved || currentReviews.some(review => review.reviewer_role === "department_head" && review.decision === "approved"),
    fullyApproved,
  ];
  return ["Submitted", "Adviser review", "Department head review", "Approved"].map((label, index) => ({
    label, state: current === index ? "current" : current !== undefined && index > current ? "upcoming" : completed[index] ? "completed" : "upcoming",
  }));
}

// Merge only unambiguous records of the same revision decision. Missing dates,
// different remarks, roles, or multiple candidates stay separate to retain history.
export function getManuscriptFeedback(data: Pick<StudentManuscriptDetail, "reviews" | "revisions"> & Partial<Pick<StudentManuscriptDetail, "versions">>): ManuscriptFeedbackEntry[] {
  const matches = (review: StudentManuscriptDetail["reviews"][number], revision: StudentManuscriptDetail["revisions"][number]) => {
    const reviewedAt = review.reviewed_at || review.created_at;
    if (revision.manuscript_version_id && review.reviewer_id && revision.requested_by) {
      const version = data.versions?.find(item => item.id === revision.manuscript_version_id);
      if (version) return review.decision === "revision_required" && review.reviewer_role === revision.reviewer_role &&
        review.reviewer_id === revision.requested_by && review.version_number === version.version_number && review.remarks === revision.remarks;
    }
    if (!reviewedAt || !revision.created_at) return false;
    return review.decision === "revision_required" && review.reviewer_role === revision.reviewer_role &&
      review.remarks === revision.remarks &&
      new Date(reviewedAt).getTime() === new Date(revision.created_at).getTime();
  };
  const usedRevisions = new Set<number>();
  const entries: ManuscriptFeedbackEntry[] = data.reviews.map(review => {
    const candidates = data.revisions.filter(revision => matches(review, revision));
    const revision = candidates.length === 1 && data.reviews.filter(other => matches(other, candidates[0])).length === 1 ? candidates[0] : undefined;
    if (revision) usedRevisions.add(revision.id);
    return { key: "review-" + review.id, review, revision };
  });
  entries.push(...data.revisions.filter(revision => !usedRevisions.has(revision.id)).map(revision => ({ key: "revision-" + revision.id, revision })));
  const timestamp = (entry: ManuscriptFeedbackEntry) => {
    const value = entry.review?.reviewed_at || entry.review?.created_at || entry.revision?.created_at;
    const time = value ? new Date(value).getTime() : NaN;
    return Number.isNaN(time) ? -Infinity : time;
  };
  return entries.sort((a, b) => timestamp(b) - timestamp(a) || a.key.localeCompare(b.key));
}

export function formatRevisionRemainingTime(value: string | null, today = new Date()) {
  if (!value) return "No deadline assigned";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "No valid deadline recorded";
  const date = new Date(value + "T00:00:00");
  if (Number.isNaN(date.getTime()) || date.getFullYear() !== Number(value.slice(0, 4)) || date.getMonth() + 1 !== Number(value.slice(5, 7)) || date.getDate() !== Number(value.slice(8, 10))) return "No valid deadline recorded";
  const days = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
  if (days === 0) return "Due today";
  const count = Math.abs(days);
  return days < 0 ? count + " day" + (count === 1 ? "" : "s") + " overdue" : days + " day" + (days === 1 ? "" : "s") + " remaining";
}

export const manuscriptDetailTabs = [
  { key: "overview", label: "Overview", hash: "#overview", panelId: "manuscript-overview" },
  { key: "feedback", label: "Feedback & Revisions", hash: "#revision-requests", panelId: "revision-requests" },
  { key: "versions", label: "Version History", hash: "#version-history", panelId: "version-history" },
] as const;

export function getManuscriptDetailTab(hash: string) {
  if (hash === "#resubmit-manuscript" || hash === "#revision-requests" || hash === "#feedback-revisions") return "feedback";
  if (hash === "#version-history" || hash === "#manuscript-pdf-actions") return "versions";
  return "overview";
}

export function getRevisionDeadline(value: string | null, today = new Date()) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00");
  if (Number.isNaN(date.getTime()) || date.getFullYear() !== Number(value.slice(0, 4)) ||
    date.getMonth() + 1 !== Number(value.slice(5, 7)) || date.getDate() !== Number(value.slice(8, 10))) return null;
  const remaining = formatRevisionRemainingTime(value, today);
  const dayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const threshold = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3);
  return {
    date: value,
    label: "Due " + new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date),
    remaining,
    tone: date < dayStart ? "danger" : date <= threshold ? "warning" : "normal",
  };
}

export function getManuscriptVersions(data: Pick<StudentManuscriptDetail, "versions">) {
  return [...data.versions].sort((a, b) => b.version_number - a.version_number || b.id - a.id);
}

export function getManuscriptKeywords(value: string | null): string[] {
  if (!value?.trim()) return [];
  let keywords: string[];
  try {
    const parsed: unknown = JSON.parse(value);
    keywords = Array.isArray(parsed) ? parsed.filter((keyword): keyword is string => typeof keyword === "string") : value.split(",");
  } catch { keywords = value.split(","); }
  return [...new Set(keywords.map(keyword => keyword.trim()).filter(Boolean))];
}

export function getVersionReviewOutcome(data: Pick<StudentManuscriptDetail, "reviews">, versionNumber: number) {
  const reviews = data.reviews.filter(review => review.version_number === versionNumber && review.decision !== "pending")
    .sort((a, b) => (b.reviewed_at || b.created_at || "").localeCompare(a.reviewed_at || a.created_at || "") || b.id - a.id);
  const latest = reviews[0];
  if (!latest) return "No review decision recorded";
  return (latest.reviewer_role === "adviser" ? "Adviser: " : "Department head: ") + latest.decision.replaceAll("_", " ");
}
