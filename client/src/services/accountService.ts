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
  if (response.status === 401) notifyAuthSessionExpired();
  let result: { success?: boolean; message?: string; data?: T };
  try { result = await response.json(); } catch { throw new Error('The backend returned an unreadable response.'); }
  if (!response.ok || !result.success) throw new Error(result.message || 'Unable to update your account.');
  return result.data as T;
}

export function updateAccountInfo(token: string, input: Pick<AuthUser, 'first_name' | 'last_name'> & { student_number?: string }) {
  return update<AuthUser>('', token, input);
}
export function changePassword(token: string, password: string) {
  return update<void>('/password', token, { password });
}
