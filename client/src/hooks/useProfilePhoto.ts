import { useEffect, useState } from 'react';
import { useAuth } from './useAuth';
import { getProfilePhoto, PROFILE_PHOTO_CHANGED_EVENT } from '../services/profilePhotoService';

// Loads the signed-in user's private photo through the authenticated API as a revocable object URL.
export function useProfilePhoto() {
  const { token } = useAuth();
  const [url, setUrl] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const reload = () => setVersion(current => current + 1);
    window.addEventListener(PROFILE_PHOTO_CHANGED_EVENT, reload);
    return () => window.removeEventListener(PROFILE_PHOTO_CHANGED_EVENT, reload);
  }, []);
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    getProfilePhoto(token, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      objectUrl = blob ? URL.createObjectURL(blob) : null;
      setUrl(objectUrl);
    }).catch(() => { if (!controller.signal.aborted) setUrl(null); }); // Fall back to initials.
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [token, version]);
  return token ? url : null;
}
