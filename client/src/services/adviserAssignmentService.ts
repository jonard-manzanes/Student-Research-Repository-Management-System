import { API_ORIGIN } from '../config/api';
import { notifyAuthSessionExpired } from '../contexts/sessionEvents';
import { MANUSCRIPTS_CHANGED_EVENT } from './manuscriptService';
import type { AdviserAssignmentOverview, AdviserJoinCode, HeadAssignmentDetail, HeadAssignmentOverview, ReassignmentInput, StudentAdviserStatus } from '../types/adviserAssignment';

export const ADVISER_ASSIGNMENTS_CHANGED_EVENT = 'adviser-assignments-changed';
async function request<T>(path: string, token: string | null, options: RequestInit = {}): Promise<T> {
  if (!token) throw new Error('Please sign in again.');
  let response: Response;
  try { response = await fetch(API_ORIGIN + '/api/adviser-assignments' + path, { ...options, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, ...options.headers } }); }
  catch (error) {
    if (options.signal?.aborted) throw error;
    throw new Error('Could not connect to the backend. Please try again.', { cause: error });
  }
  if (response.status === 401) notifyAuthSessionExpired(response);
  let result: { success: boolean; data?: T; message?: string };
  try { result = await response.json(); } catch { throw new Error('The backend returned an unreadable response.'); }
  if (!response.ok || !result.success || result.data === undefined) throw new Error(result.message || 'Unable to update adviser assignments.');
  if (options.method && options.method !== 'GET') {
    window.dispatchEvent(new Event(ADVISER_ASSIGNMENTS_CHANGED_EVENT));
    window.dispatchEvent(new Event(MANUSCRIPTS_CHANGED_EVENT));
  }
  return result.data;
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const getStudentAdviser = (token: string | null, signal?: AbortSignal) => request<StudentAdviserStatus>('/student', token, { signal });
export const requestAdviser = (token: string | null, code: string) => request<StudentAdviserStatus>('/student/requests', token, json('POST', { code: code.trim().toUpperCase() }));
export const getAdviserAssignments = (token: string | null, signal?: AbortSignal) => request<AdviserAssignmentOverview>('/adviser', token, { signal });
export const generateAdviserCode = (token: string | null, expiresOn: string, regenerate = false) => request<AdviserJoinCode>('/adviser/code' + (regenerate ? '/regenerate' : ''), token, json('POST', { expiresOn }));
export const revokeAdviserCode = (token: string | null) => request<{ revoked: boolean }>('/adviser/code', token, { method: 'DELETE' });
export const reviewAdviserRequest = (token: string | null, id: number, decision: 'approve' | 'reject') => request<{ status: string }>(`/adviser/requests/${id}/${decision}`, token, json('POST', {}));
export const getHeadAssignments = (token: string | null, signal?: AbortSignal) => request<HeadAssignmentOverview>('/head', token, { signal });
export const getHeadAssignmentStudent = (token: string | null, id: number, signal?: AbortSignal) => request<HeadAssignmentDetail>(`/head/students/${id}`, token, { signal });
export const changeStudentAdviser = (token: string | null, id: number, input: ReassignmentInput) => request<StudentAdviserStatus>(`/head/students/${id}`, token, json('PUT', input));

// In-memory only: set on a fresh student login, cleared once the dashboard shows it, and gone on page refresh.
let loginAdviserNoticePending = false;
export function markLoginAdviserNotice() { loginAdviserNoticePending = true; }
export function hasLoginAdviserNotice() { return loginAdviserNoticePending; }
export function clearLoginAdviserNotice() { loginAdviserNoticePending = false; }
