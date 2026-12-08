import { API_ORIGIN } from '../config/api';
import { notifyAuthSessionExpired } from '../contexts/sessionEvents';
import type { EnrollmentData, EnrollmentPreview } from '../types/enrollment';
async function request(token: string | null, path: string, options: RequestInit = {}) {
  if (!token) throw new Error('Sign in to manage enrollment.');
  const response = await fetch(API_ORIGIN + '/api/head/enrollment' + path, {
    ...options, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, ...options.headers },
  });
  if (response.status === 401) notifyAuthSessionExpired(response);
  return response;
}
async function json<T>(token: string | null, path: string, options: RequestInit = {}): Promise<T> {
  const response = await request(token,path,options);
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || 'Unable to manage enrollment.');
  return result.data;
}
export function getEnrollment(token: string | null, query: Record<string,string>, signal?: AbortSignal) {
  return json<EnrollmentData>(token,'?' + new URLSearchParams(query),{ signal });
}
export function updateEnrollment(token: string | null, path: string, body: unknown, method = 'POST') {
  return json<{ imported?: number }>(token,path,{ method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body) });
}
export function previewEnrollment(token: string | null, file: File) {
  const body = new FormData(); body.append('file',file);
  return json<EnrollmentPreview>(token,'/preview',{ method:'POST',body });
}
export async function downloadEnrollmentTemplate(token: string | null) {
  const response = await request(token,'/template');
  if (!response.ok) throw new Error('Unable to download template.');
  const url = URL.createObjectURL(await response.blob()), a = document.createElement('a');
  a.href = url; a.download = 'enrollment-template.xlsx'; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
}
