import { API_ORIGIN } from '../config/api';
import { notifyAuthSessionExpired } from '../contexts/sessionEvents';
import type { AnalyticsFilters, AdminAnalyticsData, AdminGeneratedReport } from '../types/adminAnalytics';

async function request(token:string|null, path:string, init:RequestInit = {}) {
  if (!token) throw new Error('Please sign in again.');
  const response = await fetch(API_ORIGIN+'/api/admin'+path,{...init,cache:'no-store',headers:{Authorization:'Bearer '+token,...(init.body?{'Content-Type':'application/json'}:{}),...init.headers}});
  if (response.status===401) notifyAuthSessionExpired(response);
  if (!response.ok) { const error = await response.json().catch(() => ({})); throw new Error(error.message || 'Unable to load analytics or report.'); }
  return response;
}
export async function getAdminAnalytics(token:string|null,filters:AnalyticsFilters,signal?:AbortSignal):Promise<AdminAnalyticsData> {
  const query = new URLSearchParams(Object.entries(filters).filter(([,value])=>value));
  const response = await request(token,'/analytics?'+query,{signal});
  return (await response.json()).data;
}
export async function generateAdminReport(token:string|null,filters:AnalyticsFilters,type:string,signal?:AbortSignal):Promise<AdminGeneratedReport> {
  const response = await request(token,'/reports',{method:'POST',body:JSON.stringify({...filters,type}),signal});
  return (await response.json()).data;
}
export async function exportAdminReport(token:string|null,id:string,format:'pdf'|'csv',signal?:AbortSignal):Promise<Blob> {
  return (await request(token,`/reports/${encodeURIComponent(id)}/export/${format}`,{signal})).blob();
}
