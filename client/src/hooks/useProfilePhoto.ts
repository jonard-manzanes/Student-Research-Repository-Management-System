import { useEffect, useState } from 'react';
import { useAuth } from './useAuth';
import { getProfilePhoto, PROFILE_PHOTO_CHANGED_EVENT } from '../services/profilePhotoService';

// One shared download per signed-in token: the header avatar and profile page reuse it across visits
// until the photo is changed or another account signs in.
let cache: { token: string; photo: Promise<string | null>; resolved?: string | null } | null = null;
function clearCache() {
  const previous = cache;
  cache = null;
  previous?.photo.then(url => { if (url) URL.revokeObjectURL(url); }, () => {});
}
function loadPhoto(token: string) {
  if (cache?.token === token) return cache.photo;
  clearCache();
  const entry: NonNullable<typeof cache> = { token, photo: getProfilePhoto(token).then(blob => blob ? URL.createObjectURL(blob) : null) };
  entry.photo.then(url => { entry.resolved = url; }, () => { if (cache === entry) cache = null; }); // Failures are retried next time.
  cache = entry;
  return entry.photo;
}
// Registered before any component listener, so a changed photo is never served from the old cache.
if (typeof window !== 'undefined') window.addEventListener(PROFILE_PHOTO_CHANGED_EVENT, clearCache);

// Loads the signed-in user's private photo through the authenticated API as a revocable object URL.
export function useProfilePhoto() {
  const { token } = useAuth();
  const [url, setUrl] = useState<string | null>(() => cache && cache.token === token ? cache.resolved ?? null : null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const reload = () => setVersion(current => current + 1);
    window.addEventListener(PROFILE_PHOTO_CHANGED_EVENT, reload);
    return () => window.removeEventListener(PROFILE_PHOTO_CHANGED_EVENT, reload);
  }, []);
  useEffect(() => {
    if (!token) return;
    let active = true;
    loadPhoto(token).then(photo => { if (active) setUrl(photo); }, () => { if (active) setUrl(null); }); // Fall back to initials.
    return () => { active = false; };
  }, [token, version]);
  return token ? url : null;
}
