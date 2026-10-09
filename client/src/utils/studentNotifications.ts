import type { NotificationFilter, StudentDashboardData } from "../types/studentManuscript";

export function filterStudentUpdates(updates: StudentDashboardData["updates"], filter: NotificationFilter) {
  return updates.filter(update => filter === "all" || (filter === "unread" ? update.is_read === 0 : update.is_read === 1));
}
export function formatNotificationTimestamp(value: string | null) {
  if (!value) return "Time not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Time not recorded" : new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  }).format(date);
}
