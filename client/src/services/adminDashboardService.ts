import { API_ORIGIN } from '../config/api';
import { notifyAuthSessionExpired } from '../contexts/sessionEvents';
import type { AdminDashboardData } from '../types/adminDashboard';

export async function getAdminDashboard(token: string | null, signal?: AbortSignal): Promise<AdminDashboardData> {
  if (!token) throw new Error('Please sign in again.');
  const response = await fetch(API_ORIGIN + '/api/admin/dashboard', {
    headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', signal,
  });
  if (response.status === 401) notifyAuthSessionExpired(response);
  const result = await response.json();
  if (!response.ok || !result.success || !result.data) throw new Error(result.message || 'Unable to load administrator dashboard.');
  return result.data;
}
