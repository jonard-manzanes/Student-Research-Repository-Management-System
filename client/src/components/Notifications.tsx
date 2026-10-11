import { useEffect, useEffectEvent, useSyncExternalStore } from "react";
import type { NotificationKind, ToastNotification } from "../types/notification";
import { getNotifications, showNotification, subscribeNotifications, releaseNotification } from "../services/notificationService";
import "./notifications.css";

const emptyNotifications: ToastNotification[] = [];
const getServerNotifications = () => emptyNotifications;

// Adapt existing page-owned feedback without adding notifications to API services.
export function NotificationMessage({ kind, message, onDismiss }: {
  kind: NotificationKind; message: string; onDismiss?: () => void;
}) {
  const dismissed = useEffectEvent(() => onDismiss?.());
  useEffect(() => {
    const id = showNotification(kind, message, dismissed);
    return () => { if (id !== null) releaseNotification(id, dismissed); };
  }, [kind, message]);
  return null;
}

export function NotificationViewport() {
  const notifications = useSyncExternalStore(subscribeNotifications, getNotifications, getServerNotifications);
  return <section className="toast-viewport" aria-label="Notifications">
    {notifications.map(item => <div key={item.id} className={"toast-notification toast-" + item.kind}>
      <p role={item.kind === "error" || item.kind === "warning" ? "alert" : "status"} aria-atomic="true">{item.message}</p>
    </div>)}
  </section>;
}
