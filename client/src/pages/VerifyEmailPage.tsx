import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { EMAIL_ERROR, isValidEmail } from '../auth/emailValidation';
import AccountRecoveryLayout from '../components/AccountRecoveryLayout';
import { resendVerification, verifyEmail } from '../services/authService';

const TOKEN_PATTERN = /^[a-f0-9]{64}$/;
// Tokens are single use: share one request per token so StrictMode's double effect does not consume it twice.
const verifications = new Map<string, ReturnType<typeof verifyEmail>>();

type Status = 'verifying' | 'verified' | 'failed';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const validToken = TOKEN_PATTERN.test(token);
  const [status, setStatus] = useState<Status>(validToken ? 'verifying' : 'failed');
  const [error, setError] = useState(validToken ? '' : 'This verification link is incomplete or malformed.');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [resendError, setResendError] = useState('');
  const [resendMessage, setResendMessage] = useState('');
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (!validToken) return;
    let active = true;
    if (!verifications.has(token)) verifications.set(token, verifyEmail(token));
    verifications.get(token)!.then(
      result => { if (active) {setMessage(result.message); setStatus('verified');} },
      (verifyError: unknown) => {
        if (!active) return;
        setStatus('failed');
        setError(verifyError instanceof Error ? verifyError.message : 'Unable to verify your email.');
      },
    );
    return () => { active = false; };
  }, [token, validToken]);

  async function handleResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValidEmail(email)) { setResendError(EMAIL_ERROR); return; }
    setResendError('');
    setIsSending(true);
    try {
      const result = await resendVerification(email);
      setResendMessage(result.message);
    } catch (requestError) {
      setResendError(requestError instanceof Error ? requestError.message : 'Unable to send a new link.');
    } finally {
      setIsSending(false);
    }
  }

  if (status === 'verifying') {
    return <AccountRecoveryLayout kicker="ACCOUNT VERIFICATION" title="Verifying your email" subtitle="This only takes a moment.">
      <p className="forgot-password-guidance" role="status" aria-live="polite">Confirming your verification link...</p>
    </AccountRecoveryLayout>;
  }

  if (status === 'verified') {
    return <AccountRecoveryLayout kicker="ACCOUNT VERIFICATION" title="Email verified" subtitle="Your email address has been confirmed.">
      <div className="forgot-password-guidance" role="status" aria-live="polite">
        <p>{message}</p>
        <Link className="login-submit reset-password-action" to="/login">Go to sign in</Link>
      </div>
    </AccountRecoveryLayout>;
  }

  return <AccountRecoveryLayout kicker="ACCOUNT VERIFICATION" title="Verification failed" subtitle="We could not verify your email with this link.">
    <p className="forgot-password-error" role="alert">{error}</p>
    {resendMessage ? <p className="forgot-password-guidance" role="status" aria-live="polite">{resendMessage}</p>
      : <form className="login-form" onSubmit={handleResend}>
        <label htmlFor="verify-email">Email address</label>
        <input id="verify-email" type="email" autoComplete="email" placeholder="juan.delacruz@evsu.edu.ph" maxLength={254} required
          value={email} aria-invalid={Boolean(resendError)} aria-describedby={resendError ? 'verify-email-error' : undefined}
          onChange={event => { setEmail(event.target.value); setResendError(''); }} />
        {resendError && <p id="verify-email-error" className="forgot-password-error" role="alert">{resendError}</p>}
        <button className="login-submit" type="submit" disabled={isSending} aria-busy={isSending}>
          {isSending ? 'Sending link...' : 'Send a new verification link'}
        </button>
      </form>}
  </AccountRecoveryLayout>;
}
