import { API_ORIGIN } from '../config/api';
import { notifyAuthSessionExpired } from '../contexts/sessionEvents';
import type { AdminStoredActivityLog } from '../types/adminActivityLog';
export async function getAdminActivityLogs(token:string|null,signal?:AbortSignal):Promise<{logs:AdminStoredActivityLog[]}> {
  if (!token) throw new Error('Please sign in again.');
  const response=await fetch(API_ORIGIN+'/api/admin/activity-logs',{signal,cache:'no-store',headers:{Authorization:'Bearer '+token}});
  if(response.status===401) notifyAuthSessionExpired();
  const result=await response.json();
  if(!response.ok || !result.success || !result.data) throw new Error(result.message || 'Unable to load activity logs.');
  return result.data;
}
