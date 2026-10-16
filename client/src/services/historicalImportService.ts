import { API_ORIGIN } from '../config/api';
import { notifyAuthSessionExpired } from '../contexts/sessionEvents';
import type { HistoricalMetadata, RepositoryAdminData, RepositoryAdminRecord, RepositoryAdminDetail } from '../types/historicalImport';
import type { PublicVerification } from '../types/verification';
const base = '/api/admin/repository';
async function request(path: string, token: string | null, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(API_ORIGIN + path, { ...init, headers, cache: 'no-store' });
  if (response.status === 401) notifyAuthSessionExpired();
  if (!response.ok) { const result = await response.json().catch(() => ({})); throw new Error(result.message || 'Repository request failed.'); }
  return response;
}
async function json<T>(path: string, token: string | null, init?: RequestInit): Promise<T> {
  const response = await request(path, token, init); return (await response.json()).data;
}
function body(value: unknown, method = 'POST'): RequestInit { return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) }; }
export const getAdminRepository = (token: string | null, signal?: AbortSignal) => json<RepositoryAdminData>(base, token, { signal });
export const getAdminRepositoryDetail = (token: string | null, id: number, signal?: AbortSignal) => json<RepositoryAdminDetail>(`${base}/${id}/details`, token, { signal });
export const createHistoricalDraft = (token: string | null, input: HistoricalMetadata) => json<RepositoryAdminRecord>(base + '/historical', token, body(input));
export const correctHistoricalMetadata = (token: string | null, id: number, input: HistoricalMetadata, correctionReason: string, metadataRevision: number) => json<RepositoryAdminRecord>(`${base}/historical/${id}`, token, body({ ...input, correctionReason, metadataRevision }, 'PATCH'));
export const verifyHistoricalRecord = (token: string | null, id: number, metadataRevision: number, notes: string) => json<RepositoryAdminRecord>(`${base}/historical/${id}/verify`, token, body({ metadataRevision, notes, provenanceConfirmed: true, permissionConfirmed: true }));
export function uploadHistoricalPdf(token: string | null, id: number, file: File, kind: 'original' | 'evidence') {
  const form = new FormData(); form.set('pdf', file);
  return json<RepositoryAdminRecord>(`${base}/historical/${id}/${kind}`, token, { method: 'POST', body: form });
}
export async function downloadHistoricalFile(token: string | null, id: number, kind: 'original' | 'evidence' | 'qr') {
  const response = await request(`${base}/historical/${id}/${kind}`, token);
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `historical-${id}-${kind}.${kind === 'qr' ? 'svg' : 'pdf'}`; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const getRepositoryVerification = (code: string, signal?: AbortSignal) => json<PublicVerification>('/api/repository/verify/' + encodeURIComponent(code), null, { signal });
