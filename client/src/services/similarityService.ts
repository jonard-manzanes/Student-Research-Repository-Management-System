import { API_ORIGIN } from '../config/api';
import { notifyAuthSessionExpired } from '../contexts/sessionEvents';
import type { SimilarityResult } from '../types/similarity';
export async function requestSimilarity(token: string, id: number, version: number, method: 'GET' | 'POST', signal?: AbortSignal): Promise<SimilarityResult> {
  const response = await fetch(`${API_ORIGIN}/api/similarity/manuscripts/${id}`, {
    method, signal, cache: 'no-store', headers: { Authorization: `Bearer ${token}`, ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}) },
    ...(method === 'POST' ? { body: JSON.stringify({ version }) } : {}),
  });
  if (response.status === 401) notifyAuthSessionExpired(response);
  const result = await response.json() as { success: boolean; data?: SimilarityResult; message?: string };
  if (!response.ok || !result.success || !result.data) throw new Error(result.message || 'Internal similarity report is unavailable.');
  return result.data;
}
