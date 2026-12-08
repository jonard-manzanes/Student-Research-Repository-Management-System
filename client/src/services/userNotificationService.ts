import { API_ORIGIN } from '../config/api';
import { notifyAuthSessionExpired } from '../contexts/sessionEvents';
import type { AssignmentToastClaim, UserNotificationList } from '../types/notification';
import type { NotificationFilter } from '../types/studentManuscript';

async function request<T>(token: string | null, path: string, method = 'GET', signal?: AbortSignal, body?: object): Promise<T> {
  if (!token) throw new Error('Your session is no longer active. Please sign in again.');
  const response = await fetch(API_ORIGIN + '/api/notifications' + path, { method, headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, cache: 'no-store', signal,
    ...(body ? { body: JSON.stringify(body) } : {}) });
  if (response.status === 401) notifyAuthSessionExpired(response);
  let result: { success: boolean; data?: T; message?: string };
  try { result = await response.json(); } catch { throw new Error('The backend returned an unreadable response.'); }
  if (!response.ok || !result.success || result.data === undefined) throw new Error(result.message || 'Could not update notifications.');
  return result.data;
}
export const getUserNotifications = (token: string | null, state: NotificationFilter, page: number, signal?: AbortSignal, pageSize = 10) =>
  request<UserNotificationList>(token, '?' + new URLSearchParams({ state, page: String(page), pageSize: String(pageSize) }), 'GET', signal);
export const markUserNotificationsRead = (token: string | null, id?: number) =>
  request<{ updated: number }>(token, id === undefined ? '/read-all' : '/' + id + '/read', 'PATCH');
export const claimAssignmentToast = (token: string | null, signal?: AbortSignal) =>
  request<AssignmentToastClaim | null>(token, '/adviser-assignment-toast/claim', 'POST', signal);
export const markAssignmentToastDisplayed = (token: string | null, claim: AssignmentToastClaim) =>
  request<{ updated: number }>(token, '/' + claim.id + '/displayed', 'PATCH', undefined, { claimToken: claim.claimToken });
