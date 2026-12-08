import { API_ORIGIN } from '../config/api';
import { notifyAuthSessionExpired } from '../contexts/sessionEvents';
import type { AdminDepartment, AdminProgram, AdminUser } from '../types/admin';
export type AdminUserSaveInput = Omit<AdminUser, 'id' | 'createdAt' | 'lastSeenAt'> & { password?: string };
export interface AdminUsersData { users: AdminUser[]; departments: AdminDepartment[]; programs: AdminProgram[] }
async function request<T>(token: string | null, path: string, options: RequestInit = {}): Promise<T> {
  if (!token) throw new Error('Please sign in again.');
  const response = await fetch(API_ORIGIN + '/api/admin/users' + path, { ...options, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } });
  if (response.status === 401) notifyAuthSessionExpired(response);
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || 'Unable to manage accounts.');
  return result.data;
}
export const getAdminUsers = (token: string | null, signal: AbortSignal) => request<AdminUsersData>(token, '', { signal });
export const deleteAdminUser = (token: string | null, id: string) => request<{ id: string }>(token, '/' + encodeURIComponent(id), { method: 'DELETE' });
export const saveAdminUser = (token: string | null, input: AdminUserSaveInput, id?: string) => request<{id:string;verificationRequired?:boolean}>(token, id ? '/' + encodeURIComponent(id) : '', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(input) });
