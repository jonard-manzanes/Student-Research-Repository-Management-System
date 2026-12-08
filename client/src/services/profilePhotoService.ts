import { API_ORIGIN } from '../config/api';
import { notifyAuthSessionExpired } from '../contexts/sessionEvents';

export const PROFILE_PHOTO_CHANGED_EVENT = 'profile-photo-changed';
export const MAX_PROFILE_PHOTO_SIZE = 2 * 1024 * 1024;
// Originals are cropped and resized in the browser before upload, so larger source files are accepted.
export const MAX_PROFILE_PHOTO_SOURCE_SIZE = 15 * 1024 * 1024;
export const PROFILE_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const endpoint = API_ORIGIN + '/api/profile/photo';

async function send(token: string | null, options: RequestInit = {}): Promise<Response> {
  if (!token) throw new Error('Please sign in again.');
  let response: Response;
  try { response = await fetch(endpoint, { ...options, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, ...options.headers } }); }
  catch (error) {
    if (options.signal?.aborted) throw error;
    throw new Error('Could not connect to the backend. Please try again.', { cause: error });
  }
  if (response.status === 401) notifyAuthSessionExpired(response);
  return response;
}

async function mutate(token: string | null, options: RequestInit) {
  const response = await send(token, options);
  let result: { success?: boolean; message?: string };
  try { result = await response.json(); } catch { throw new Error('The backend returned an unreadable response.'); }
  if (!response.ok || !result.success) throw new Error(result.message || 'Unable to update your profile photo.');
  window.dispatchEvent(new Event(PROFILE_PHOTO_CHANGED_EVENT));
}

// Returns null when the account has no photo yet.
export async function getProfilePhoto(token: string | null, signal?: AbortSignal): Promise<Blob | null> {
  const response = await send(token, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Unable to load your profile photo.');
  return response.blob();
}

export function validateProfilePhotoSource(file: File): string | null {
  if (!PROFILE_PHOTO_TYPES.includes(file.type)) return 'Choose a JPEG, PNG or WebP image.';
  if (file.size > MAX_PROFILE_PHOTO_SOURCE_SIZE) return 'Choose an image of 15 MB or smaller.';
  return null;
}

export function validateProfilePhoto(file: File): string | null {
  if (!PROFILE_PHOTO_TYPES.includes(file.type)) return 'Choose a JPEG, PNG or WebP image.';
  if (file.size > MAX_PROFILE_PHOTO_SIZE) return 'The photo must be 2 MB or smaller.';
  return null;
}

export function uploadProfilePhoto(token: string | null, file: File) {
  const body = new FormData();
  body.append('photo', file);
  return mutate(token, { method: 'PUT', body });
}

export const removeProfilePhoto = (token: string | null) => mutate(token, { method: 'DELETE' });
