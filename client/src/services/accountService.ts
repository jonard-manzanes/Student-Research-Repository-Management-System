import { API_ORIGIN } from '../config/api';
import { notifyAuthSessionExpired } from '../contexts/sessionEvents';
import type { AuthUser } from '../types/User';

async function update<T>(path: string, token: string, body: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(API_ORIGIN + '/api/auth/me' + path, {
      method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch { throw new Error('Could not connect to the backend. Please try again.'); }
  if (response.status === 401) notifyAuthSessionExpired(response);
  let result: { success?: boolean; message?: string; data?: T };
  try { result = await response.json(); } catch { throw new Error('The backend returned an unreadable response.'); }
  if (!response.ok || !result.success) throw new Error(result.message || 'Unable to update your account.');
  return result.data as T;
}

export async function getAccountInfo(token: string | null, signal?: AbortSignal): Promise<AuthUser> {
  if (!token) throw new Error('Your session is no longer active. Please sign in again.');
  let response: Response;
  try {
    response = await fetch(API_ORIGIN + '/api/auth/me', {
      method: 'GET', cache: 'no-store', signal,
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Could not connect to the backend. Please try again.', { cause: error });
  }
  if (response.status === 401) notifyAuthSessionExpired(response);
  let result: { success?: boolean; message?: string; data?: { user?: AuthUser } };
  try { result = await response.json(); } catch { throw new Error('The backend returned an unreadable response.'); }
  if (!response.ok || !result.success || !result.data?.user) throw new Error(result.message || 'Unable to load your account information.');
  return result.data.user;
}

export function updateAccountInfo(token: string, input: Pick<AuthUser, 'first_name' | 'last_name'> & { student_number?: string }) {
  return update<AuthUser>('', token, input);
}
export function changePassword(token: string, password: string) {
  return update<void>('/password', token, { password });
}
