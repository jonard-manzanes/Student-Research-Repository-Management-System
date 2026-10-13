import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useProfilePhoto } from '../hooks/useProfilePhoto';
import { uploadProfilePhoto, validateProfilePhoto, validateProfilePhotoSource, PROFILE_PHOTO_TYPES } from '../services/profilePhotoService';
import { ProfilePhotoCropper } from './ProfilePhotoCropper';
import { showNotification } from '../services/notificationService';

// Profile summary avatar: the avatar opens the file picker, then the chosen image is cropped before upload.
export function ProfilePhoto({ initials, name, children }: { initials: string; name: string; children: ReactNode }) {
  const { token } = useAuth();
  const photoUrl = useProfilePhoto();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<File | null>(null);
  async function run(action: () => Promise<void>, message: string) {
    setBusy(true);
    try { await action(); showNotification('success', message, undefined, 3000); return true; }
    catch (error) { showNotification('error', error instanceof Error ? error.message : 'Unable to update your profile photo.', undefined, 3000); return false; }
    finally { setBusy(false); }
  }
  async function saveCrop(cropped: File) {
    const problem = validateProfilePhoto(cropped);
    if (problem) { showNotification('error', problem, undefined, 3000); return; }
    if (await run(() => uploadProfilePhoto(token, cropped), 'Profile photo updated.')) setPending(null);
  }
  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const problem = validateProfilePhotoSource(file);
    if (problem) { showNotification('error', problem, undefined, 3000); return; }
    setPending(file);
  }
  return <div className="student-profile-summary">
    <button type="button" className="profile-photo-button" disabled={busy || !token} aria-busy={busy}
      aria-label={photoUrl ? 'Change profile photo' : 'Upload profile photo'} title={photoUrl ? 'Change photo' : 'Upload photo'}
      onClick={() => inputRef.current?.click()}>
      {photoUrl ? <img className="profile-photo-image" src={photoUrl} alt={'Profile photo of ' + name} />
        : <span className="student-profile-initials" aria-hidden="true">{initials}</span>}
      <span className="profile-photo-overlay" aria-hidden="true">{busy ? 'Saving…' : photoUrl ? 'Change' : 'Upload'}</span>
    </button>
    <div>
      {children}
    </div>
    <input ref={inputRef} className="visually-hidden-file-input" type="file" accept={PROFILE_PHOTO_TYPES.join(',')}
      aria-label="Choose profile photo" tabIndex={-1} onChange={choose} />
    {pending && <ProfilePhotoCropper key={pending.name + pending.lastModified + pending.size} file={pending} busy={busy} onCancel={() => setPending(null)} onSave={cropped => void saveCrop(cropped)} />}
  </div>;
}
