import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { validateNewPassword } from '../auth/passwordValidation';
import AccountRecoveryLayout from '../components/AccountRecoveryLayout';
import { resetPassword } from '../services/authService';

const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validateNewPassword(password, confirmPassword);
    if (validationError) { setError(validationError); return; }
    setError('');
    setIsSubmitting(true);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Unable to reset your password. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!TOKEN_PATTERN.test(token)) {
    return <AccountRecoveryLayout title="Invalid reset link" subtitle="This password reset link is incomplete or malformed.">
      <div className="forgot-password-guidance" role="alert">
        <p>Open the link exactly as it appears in your email, or request a new one.</p>
        <Link className="login-submit reset-password-action" to="/forgot-password">Request a new link</Link>
      </div>
    </AccountRecoveryLayout>;
  }

  if (done) {
    return <AccountRecoveryLayout title="Password updated" subtitle="Your password has been reset.">
      <div className="forgot-password-guidance" role="status" aria-live="polite">
        <p>You can now sign in with your new password.</p>
        <Link className="login-submit reset-password-action" to="/login">Go to sign in</Link>
      </div>
    </AccountRecoveryLayout>;
  }

  return <AccountRecoveryLayout title="Choose a new password" subtitle="Use at least 8 characters with an uppercase letter, lowercase letter, number, and special character.">
    <form className="login-form" onSubmit={handleSubmit}>
      <label htmlFor="new-password">New password</label>
      <div className="password-field">
        <input id="new-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Create a strong password" minLength={8} required
          value={password} onChange={event => { setPassword(event.target.value); setError(''); }} />
        <button className="password-toggle" type="button" onClick={() => setShowPassword(visible => !visible)}
          aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'HIDE' : 'SHOW'}</button>
      </div>
      <label htmlFor="confirm-password">Confirm new password</label>
      <input id="confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Re-enter your new password" required
        value={confirmPassword} aria-invalid={Boolean(error)} aria-describedby={error ? 'reset-password-error' : undefined}
        onChange={event => { setConfirmPassword(event.target.value); setError(''); }} />
      {error && <p id="reset-password-error" className="forgot-password-error" role="alert">
        {error}{error.includes('expired') && <> <Link to="/forgot-password">Request a new link</Link></>}
      </p>}
      <button className="login-submit" type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
        {isSubmitting ? 'Updating password...' : 'Reset password'}
      </button>
    </form>
  </AccountRecoveryLayout>;
}
