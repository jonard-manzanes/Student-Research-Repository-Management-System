import type { NotificationKind, ToastNotification } from "../types/notification";

export const notificationDurations: Record<NotificationKind, number> = {
  success: 4000, error: 6000, warning: 5000, info: 4000,
};
let notifications: ToastNotification[] = [];
let nextId = 0;
const listeners = new Set<() => void>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();
const dismissCallbacks = new Map<number, Set<() => void>>();
const emit = () => listeners.forEach(listener => listener());
export const getNotifications = () => notifications;
export function subscribeNotifications(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function dismissNotification(id: number, notify = true) {
  if (!notifications.some(item => item.id === id)) return;
  clearTimeout(timers.get(id));
  timers.delete(id);
  const callbacks = dismissCallbacks.get(id);
  dismissCallbacks.delete(id);
  notifications = notifications.filter(item => item.id !== id);
  emit();
  if (notify) callbacks?.forEach(callback => callback());
}
export function showNotification(kind: NotificationKind, message: string, onDismiss?: () => void, duration = notificationDurations[kind]) {
  const text = message.trim();
  if (!text) return null;
  const existing = notifications.find(item => item.kind === kind && item.message === text);
  const id = existing?.id ?? ++nextId;
  if (!existing) {
    notifications = [...notifications, { id, kind, message: text }];
    emit();
    if (duration > 0) timers.set(id, setTimeout(() => dismissNotification(id), duration));
  }
  if (onDismiss) {
    const callbacks = dismissCallbacks.get(id) ?? new Set<() => void>();
    callbacks.add(onDismiss);
    dismissCallbacks.set(id, callbacks);
  }
  return id;
}
export function releaseNotification(id: number, callback: () => void) {
  const callbacks = dismissCallbacks.get(id);
  callbacks?.delete(callback);
  if (!callbacks?.size) dismissNotification(id, false);
}
export function clearNotifications() {
  for (const item of notifications) dismissNotification(item.id, false);
}
