export type NotificationKind = "success" | "error" | "warning" | "info";
export type ToastNotification = { id: number; kind: NotificationKind; message: string };
export type AssignmentToastClaim = { id: number; claimToken: string; title: string; adviserName: string; department: string | null };
export type UserNotificationList = {
  items: (import('./studentManuscript').StudentDashboardData['updates'][number] & { id: number; manuscript_title?: string | null })[];
  unreadCount: number;
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};
