import { useState, type FormEvent } from 'react';
import { EVSU_EMAIL_ERROR, isEvsuEmail } from '../auth/emailValidation';
import AccountRecoveryLayout from '../components/AccountRecoveryLayout';
import { requestPasswordReset } from '../services/authService';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isEvsuEmail(email)) { setError(EVSU_EMAIL_ERROR); return; }
    setError('');
    setIsSubmitting(true);
    try {
      await requestPasswordReset(email);
      setSentTo(email.trim());
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to send a reset link. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return <AccountRecoveryLayout
    title={sentTo ? 'Check your email' : 'Forgot your password?'}
    subtitle={sentTo ? 'Follow the link we sent to choose a new password.' : 'Enter your university email and we will send you a reset link.'}>
    {sentTo ? <div className="forgot-password-guidance" role="status" aria-live="polite">
      <p>If an account exists for this email, a password reset link has been sent to:</p>
      <p className="forgot-password-email">{sentTo}</p>
      <p>The link expires in 30 minutes and can be used once. Check your spam folder if it does not arrive within a few minutes.</p>
      <button type="button" className="forgot-password-link" onClick={() => setSentTo('')}>Use a different email</button>
    </div> : <form className="login-form" onSubmit={handleSubmit}>
      <label htmlFor="recovery-email">Email address</label>
      <input id="recovery-email" type="email" autoComplete="email" placeholder="you@evsu.edu.ph" maxLength={254} required
        value={email} aria-invalid={Boolean(error)} aria-describedby={error ? 'recovery-email-error' : undefined}
        onChange={event => { setEmail(event.target.value); setError(''); }} />
      {error && <p id="recovery-email-error" className="forgot-password-error" role="alert">{error}</p>}
      <button className="login-submit" type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
        {isSubmitting ? 'Sending link...' : 'Send reset link'}
      </button>
    </form>}
  </AccountRecoveryLayout>;
}
