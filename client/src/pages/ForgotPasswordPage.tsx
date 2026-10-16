import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { EVSU_EMAIL_ERROR, isEvsuEmail } from '../auth/emailValidation';
import evsuLogo from '../assets/412911380_7252823128101476_2404477524907201165_n (1).jpg';
import evsuBuilding from '../assets/EVSU-Building-2048x1150.jpg';
import './login-page.css';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isEvsuEmail(email)) { setError(EVSU_EMAIL_ERROR); return; }
    setError('');
    setRecoveryEmail(email.trim());
  }

  return <main className="login-page login-campus forgot-password-page">
    <img className="login-scene-photo" src={evsuBuilding} alt="" aria-hidden="true" />
    <img className="login-scene-watermark" src={evsuLogo} alt="" aria-hidden="true" />
    <section className="login-intro" aria-label="EVSU Ormoc Campus Research Repository">
      <div className="intro-topline">
        <img className="login-campus-logo" src={evsuLogo} alt="Eastern Visayas State University logo" width={56} height={56} />
        <span>Research Repository</span>
      </div>
      <div className="intro-copy">
        <div className="eyebrow">EVSU ORMOC CAMPUS · RESEARCH REPOSITORY</div>
        <h1>Get back to<br /><em>your research.</em></h1>
        <p>Find help accessing your university research account.</p>
      </div>
      <footer className="intro-footer"><span>STUDENT RESEARCH REPOSITORY</span><span>EVSU · ORMOC CAMPUS</span></footer>
    </section>
    <section className="login-panel">
      <div className="login-form-wrap">
        <div className="login-kicker">ACCOUNT RECOVERY</div>
        <div className="login-heading">
          <h2>{recoveryEmail ? 'Recovery assistance' : 'Forgot your password?'}</h2>
          <p>{recoveryEmail ? 'Your department administrator can help you regain access.' : 'Enter your university email for recovery guidance.'}</p>
        </div>
        {recoveryEmail ? <div className="forgot-password-guidance" role="status" aria-live="polite">
          <p>Contact your department administrator and provide your university email:</p>
          <p className="forgot-password-email">{recoveryEmail}</p>
          <p>Online password recovery is not available yet. No reset email has been sent.</p>
          <button type="button" className="forgot-password-link" onClick={() => setRecoveryEmail('')}>Use a different email</button>
        </div> : <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="recovery-email">Email address</label>
          <input id="recovery-email" type="email" autoComplete="email" placeholder="you@evsu.edu.ph" maxLength={254} required
            value={email} aria-invalid={Boolean(error)} aria-describedby={error ? 'recovery-email-error' : 'recovery-note'}
            onChange={event => { setEmail(event.target.value); setError(''); }} />
          {error && <p id="recovery-email-error" className="forgot-password-error" role="alert">{error}</p>}
          <p id="recovery-note" className="auth-note">Online password recovery is not available yet. Your department administrator can help with a reset.</p>
          <button className="login-submit" type="submit">Continue</button>
        </form>}
        <p className="auth-switch"><Link to="/login">Back to sign in</Link></p>
      </div>
      <footer className="login-panel-footer">© 2026 EVSU Ormoc Campus</footer>
    </section>
  </main>;
}
