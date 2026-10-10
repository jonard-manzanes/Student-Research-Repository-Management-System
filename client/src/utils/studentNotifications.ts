import type { NotificationFilter, StudentDashboardData } from "../types/studentManuscript";

export function filterStudentUpdates(updates: StudentDashboardData["updates"], filter: NotificationFilter) {
  return updates.filter(update => filter === "all" || (filter === "unread" ? update.is_read === 0 : update.is_read === 1));
}

export function uniqueStudentUpdates(updates: StudentDashboardData["updates"]) {
  const seen = new Set<string>();
  return updates.filter(update => {
    if (!update.event_id) return true;
    if (seen.has(update.event_id)) return false;
    seen.add(update.event_id);
    return true;
  });
}

export function studentNotificationContent(update: StudentDashboardData["updates"][number], manuscriptTitle?: string) {
  // The activity/review/submission branches of the API return the manuscript title
  // as their title, with the event name in description. Keep both exactly once.
  const manuscriptEvent = /^(activity|review|submission)-/.test(update.event_id);
  const relatedTitle = manuscriptTitle?.trim() || (manuscriptEvent ? update.title.trim() : "");
  const normalized = (value: string) => value.replace(/\s+/g, " ").trim().toLocaleLowerCase();
  const titleIsManuscript = relatedTitle && normalized(update.title) === normalized(relatedTitle);
  let title = (titleIsManuscript ? update.description : update.title).trim() || update.title.trim();
  let description = update.description.trim();
  if (normalized(description) === normalized(title) || normalized(description) === normalized(relatedTitle)) description = "";
  // Strip only the repeated literal title and its enclosing quotes, preserving other text.
  const withoutManuscriptTitle = (value: string) => {
    if (!relatedTitle) return value;
    for (const [open, close] of [["“", "”"], ['"', '"'], ["'", "'"]]) value = value.split(open + relatedTitle + close).join("the manuscript");
    return value.split(relatedTitle).join("the manuscript").replace(/\s+/g, " ").trim();
  };
  description = withoutManuscriptTitle(description);
  if (normalized(title) !== normalized(relatedTitle)) title = withoutManuscriptTitle(title) || title;
  return { title, description, relatedTitle: normalized(title) === normalized(relatedTitle) ? "" : relatedTitle };
}
export function formatNotificationTimestamp(value: string | null) {
  if (!value) return "Time not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Time not recorded" : new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  }).format(date);
}
