import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { EMAIL_ERROR, isValidEmail } from '../auth/emailValidation';
import AccountRecoveryLayout from '../components/AccountRecoveryLayout';
import { requestPasswordReset } from '../services/authService';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValidEmail(email)) { setError(EMAIL_ERROR); return; }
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
    subtitle={sentTo ? 'Follow the link we sent to choose a new password.' : 'Enter your email address and we will send you a reset link.'}
    hideBackLink={Boolean(sentTo)}>
    {sentTo ? <div className="forgot-confirmation" role="status" aria-live="polite">
      <p className="forgot-confirmation-copy">If an account exists for this email, we sent a password reset link to:</p>
      <div className="forgot-confirmation-email">{sentTo}</div>
      <div className="forgot-confirmation-note">
        <strong>For your security</strong>
        <span>The link expires in 30 minutes and can be used once. Check your spam folder if it does not arrive shortly.</span>
      </div>
      <div className="forgot-confirmation-links">
        <button type="button" className="forgot-confirmation-change" onClick={() => setSentTo('')}>
          Use a different email
        </button>
        <Link className="forgot-confirmation-back" to="/login">Back to sign in</Link>
      </div>
    </div> : <form className="login-form" onSubmit={handleSubmit}>
      <input id="recovery-email" type="email" aria-label="Email address" autoComplete="email" placeholder="juan.delacruz@evsu.edu.ph" maxLength={254} required
        value={email} aria-invalid={Boolean(error)} aria-describedby={error ? 'recovery-email-error' : undefined}
        onChange={event => { setEmail(event.target.value); setError(''); }} />
      {error && <p id="recovery-email-error" className="forgot-password-error" role="alert">{error}</p>}
      <button className="login-submit" type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
        {isSubmitting ? 'Sending link...' : 'Send reset link'}
        {!isSubmitting && <ArrowRight size={16} aria-hidden="true" />}
      </button>
    </form>}
  </AccountRecoveryLayout>;
}
