import { API_ORIGIN } from '../config/api';
import { notifyAuthSessionExpired } from '../contexts/sessionEvents';
import type { GrammarIgnoreInput, GrammarResult } from '../types/grammar';

export async function requestGrammar(token: string, id: number, method: 'GET' | 'POST', signal?: AbortSignal, recheck = false): Promise<GrammarResult> {
  return grammarRequest(token, `${id}${recheck ? '?recheck=true' : ''}`, method, signal);
}
export function ignoreGrammarFinding(token: string, id: number, input: GrammarIgnoreInput, signal?: AbortSignal) {
  return grammarRequest(token, `${id}/ignores`, 'POST', signal, input);
}
export function restoreGrammarPreference(token: string, id: number, preferenceId: string, signal?: AbortSignal) {
  return grammarRequest(token, `${id}/ignores/${encodeURIComponent(preferenceId)}`, 'DELETE', signal);
}
async function grammarRequest(token: string, path: string, method: string, signal?: AbortSignal, body?: GrammarIgnoreInput): Promise<GrammarResult> {
  const response = await fetch(`${API_ORIGIN}/api/grammar/manuscripts/${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, signal, cache: 'no-store',
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (response.status === 401) notifyAuthSessionExpired(response);
  let result: { success: boolean; message?: string; data?: GrammarResult };
  try { result = await response.json(); } catch { throw new Error('The grammar checker returned an unreadable response.'); }
  if (!response.ok || !result.success || !result.data) throw new Error(result.message || 'The grammar checker is unavailable. Please try again.');
  return result.data;
}
