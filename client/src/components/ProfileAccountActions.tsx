import { useRef, useState, type FormEvent } from 'react';
import { Button, Modal } from './ui';
import { useAuth } from '../hooks/useAuth';
import { changePassword, updateAccountInfo } from '../services/accountService';
import { validateNewPassword } from '../auth/passwordValidation';

/** `only` renders just one of the two buttons, so they can sit in different places on the profile. */
export function ProfileAccountActions({ only }: { only?: 'edit' | 'password' } = {}) {
  const { user, token, signIn } = useAuth();
  const canEditInformation = Boolean(user && user.role !== 'student');
  const [mode, setMode] = useState<'edit' | 'password' | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  function open(next: 'edit' | 'password') {
    if (next === 'edit' && !canEditInformation) return;
    setFirstName(user?.first_name ?? ''); setLastName(user?.last_name ?? '');
    setStudentNumber(user?.student_number ?? ''); setPassword(''); setConfirmPassword(''); setShowPassword(false);
    setError(''); setMessage(''); setMode(next);
  }
  function close() { if (!saving.current) { setMode(null); setPassword(''); setConfirmPassword(''); } }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || !token || !user) return;
    if (mode === 'edit' && !canEditInformation) return;
    const problem = mode === 'password' ? validateNewPassword(password, confirmPassword)
      : !firstName.trim() || !lastName.trim() ? 'Enter your first and last name.'
      : user.role === 'student' && studentNumber.trim() && !/^[A-Za-z0-9 -]+$/.test(studentNumber.trim()) ? 'Student ID may contain letters, numbers, spaces or hyphens.' : '';
    if (problem) { setError(problem); return; }
    saving.current = true; setBusy(true); setError('');
    try {
      if (mode === 'password') await changePassword(token, password);
      else {
        const updated = await updateAccountInfo(token, {
          first_name: firstName.trim(), last_name: lastName.trim(),
          ...(user.role === 'student' ? { student_number: studentNumber.trim() } : {}),
        });
        signIn(token, updated);
      }
      setMessage(mode === 'password' ? 'Password updated.' : 'Account information updated.');
      setMode(null); setPassword(''); setConfirmPassword('');
    } catch (error) { setError(error instanceof Error ? error.message : 'Unable to update your account.'); }
    finally { saving.current = false; setBusy(false); }
  }
  return <div className="profile-account-actions">
    <div className="profile-account-buttons">
      {only !== 'password' && canEditInformation && <Button type="button" disabled={!user || !token} onClick={() => open('edit')}>Edit information</Button>}
      {only !== 'edit' && <Button type="button" disabled={!user || !token} onClick={() => open('password')}>Change password</Button>}
    </div>
    {message && <p role="status" className="student-profile-action-note">{message}</p>}
    <Modal closeIcon className="admin-modal" title={mode === 'password' ? 'Change Password' : 'Edit account information'} open={mode !== null && (mode === 'password' || canEditInformation)} onClose={close}
      footer={<><Button type="button" variant="quiet" disabled={busy} onClick={close}>Cancel</Button><Button type="submit" form="profile-account-form" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button></>}>
      <form id="profile-account-form" className="profile-account-form" onSubmit={save}>
        {mode === 'password' ? <>
          <label htmlFor="profile-new-password">New password</label>
          <input id="profile-new-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required value={password} disabled={busy} onChange={event => setPassword(event.target.value)} />
          <label htmlFor="profile-confirm-password">Confirm new password</label>
          <input id="profile-confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required value={confirmPassword} disabled={busy} onChange={event => setConfirmPassword(event.target.value)} />
          <div className="profile-password-row">
            <label className="profile-password-toggle"><input type="checkbox" checked={showPassword} onChange={event => setShowPassword(event.target.checked)} /> Show password</label>
            <p className="student-profile-action-note">Use 8–72 characters with uppercase, lowercase, a number, and a special character.</p>
          </div>
        </> : <>
          <label htmlFor="profile-first-name">First name</label>
          <input id="profile-first-name" autoComplete="given-name" maxLength={100} required value={firstName} disabled={busy} onChange={event => setFirstName(event.target.value)} />
          <label htmlFor="profile-last-name">Last name</label>
          <input id="profile-last-name" autoComplete="family-name" maxLength={100} required value={lastName} disabled={busy} onChange={event => setLastName(event.target.value)} />
          {user?.role === 'student' && <><label htmlFor="profile-student-id">Student ID</label><input id="profile-student-id" maxLength={50} value={studentNumber} disabled={busy} onChange={event => setStudentNumber(event.target.value)} /></>}
          <p className="student-profile-action-note">Email and account role are managed by the university.</p>
        </>}
        {error && <p className="submit-field-error" role="alert">{error}</p>}
      </form>
    </Modal>
  </div>;
}
