export type NotificationKind = "success" | "error" | "warning" | "info";
export type ToastNotification = { id: number; kind: NotificationKind; message: string };
