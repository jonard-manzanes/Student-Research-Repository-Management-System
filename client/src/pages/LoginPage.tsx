import AccountRecoveryLayout from "../components/AccountRecoveryLayout";
import { NotificationMessage } from "../components/Notifications";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ArrowLeft } from "lucide-react";
import { AuthRequestError, login as submitLogin, requestLoginCode, verifyLoginCode, resendVerification } from "../services/authService";
import { SEND_SIGN_IN_VERIFICATION } from "../config/auth";
import { getRoleHomePath, getUserRole } from "../auth/roles";
import { useAuth } from "../hooks/useAuth";
import { EMAIL_ERROR, isValidEmail } from "../auth/emailValidation";
import evsuLogo from '../assets/main_logo.png';
import evsuBuilding from '../assets/EVSU-Building-2048x1150.jpg';
import './login-page.css';

function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const registrationMessage = (location.state as { message?: string } | null)?.message;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(() => {
    try { const message = window.localStorage.getItem('enrollmentRestrictionMessage') || ''; window.localStorage.removeItem('enrollmentRestrictionMessage'); return message; }
    catch { return ''; }
  });
  const [success, setSuccess] = useState(registrationMessage ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const [isResending, setIsResending] = useState(false);
  const [challenge, setChallenge] = useState<string | null>(null);
  const [codeExpiresAt, setCodeExpiresAt] = useState<number | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [code, setCode] = useState("");

  useEffect(() => {
    if (!challenge || codeExpiresAt === null) return;
    const update = () => setSecondsRemaining(Math.max(0, Math.ceil((codeExpiresAt - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [challenge, codeExpiresAt]);

  async function sendCode() {
    const result = await requestLoginCode({ email: email.trim().toLowerCase(), password });
    if (!result.data?.challenge_token) throw new Error("The backend did not return a sign-in challenge.");
    setChallenge(result.data.challenge_token);
    const expiresInMinutes = result.data.expires_in_minutes ?? 10;
    setCodeExpiresAt(Date.now() + expiresInMinutes * 60_000);
    setCode("");
    setSuccess(`We sent a 6-digit code to ${email.trim().toLowerCase()}.`);
  }

  async function resendCode() {
    if (isSubmitting || isResending) return;
    setIsResending(true);
    setError("");
    setSuccess("");
    try {
      await sendCode();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to send a new code.");
    } finally {
      setIsResending(false);
    }
  }

  async function handleResend() {
    if (isSubmitting || isResending) return;
    setIsResending(true);
    setError("");
    try {
      const result = await resendVerification(unverifiedEmail);
      setSuccess(result.message);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to resend the verification email.");
    } finally {
      setIsResending(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUnverifiedEmail("");
    if (isSubmitting || isResending) return;
    setError("");
    setSuccess("");
    if (!isValidEmail(email)) {
      setError(EMAIL_ERROR);
      return;
    }
    setIsSubmitting(true);

    try {
      if (SEND_SIGN_IN_VERIFICATION && !challenge) {
        await sendCode();
        return;
      }
      if (challenge && !/^\d{6}$/.test(code)) {
        throw new Error("Enter the 6-digit code from your email.");
      }
      if (challenge && secondsRemaining <= 0) {
        throw new Error("Code expired. Request a new code to continue.");
      }
      const result = challenge
        ? await verifyLoginCode(challenge, code)
        : await submitLogin({ email, password });
      const token = result.data?.token;
      if (!token) {
        throw new Error("Login succeeded, but the backend did not return an access token.");
      }

      const user = result.data?.user;
      if (!user || !getUserRole(user.role)) {
        throw new Error("Login succeeded, but the backend did not return a supported user role.");
      }
      if (!user.is_active) {
        throw new Error("This account is inactive. Contact your department administrator.");
      }

      signIn(token, user);
      navigate(getRoleHomePath(user.role), { replace: true });
    } catch (requestError) {
      if (requestError instanceof AuthRequestError && requestError.code === "EMAIL_NOT_VERIFIED") {
        setUnverifiedEmail(email.trim());
        setError("");
        return;
      }
      setError(requestError instanceof Error ? requestError.message : "Unable to sign in.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function changeAccount() {
    setChallenge(null);
    setCodeExpiresAt(null);
    setSecondsRemaining(0);
    setCode("");
    setPassword("");
    setError("");
    setSuccess("");
  }

  if (unverifiedEmail) return (
    <AccountRecoveryLayout title="Verify your email" kicker="EMAIL VERIFICATION" hideBackLink
      subtitle="Verify your email address before signing in to your account.">
      <div className="login-form">
        <p className="forgot-password-email" style={{ textAlign: "center" }}>{unverifiedEmail}</p>
        <p>Open the verification link in your inbox, then return here to sign in. Check your spam folder if you cannot find the email.</p>
        {error && <NotificationMessage kind="error" message={error} onDismiss={() => setError("")} />}
        {success && <NotificationMessage kind="success" message={success} />}
        <button type="button" className="login-submit" disabled={isResending || Boolean(success)}
          aria-busy={isResending} onClick={handleResend}>
          <span role="status" aria-live="polite">{isResending ? "Sending verification email..." : success ? "Verification email requested" : "Resend verification email"}</span>
          {isResending && <span className="login-spinner" aria-hidden="true" />}
          {!isResending && !success && <span aria-hidden="true">→</span>}
        </button>
        <button type="button" className="forgot-password-link" disabled={isResending}
          onClick={() => { setUnverifiedEmail(""); setError(""); setSuccess(""); setChallenge(null); setCode(""); }}>
          Back to sign in
        </button>
      </div>
    </AccountRecoveryLayout>
  );

  return (
    <main className="login-page login-campus login-sign-in">
      <img className="login-scene-photo" src={evsuBuilding} alt="" aria-hidden="true" />
      <img className="login-scene-watermark" src={evsuLogo} alt="" aria-hidden="true" />
      <section className="login-intro" aria-label="EVSU ORMOC CAMPUS - RESEARCH REPOSITORY">
        <div className="intro-topline">
          <img className="login-campus-logo" src={evsuLogo} alt="EVSU Research Repository logo" width={56} height={56} />
          <span>Research Repository</span>
        </div>
        <div className="intro-copy">
          <div className="eyebrow">EVSU ORMOC CAMPUS · RESEARCH REPOSITORY</div>
          <h1>Student research,<br /><em>well managed.</em></h1>
          <p>Access the tools you need to submit, review, and manage university research.</p>
        </div>
        <div className="intro-grid" aria-hidden="true" />
        <footer className="intro-footer">
          <span>STUDENT RESEARCH REPOSITORY</span>
          <span>EVSU · ORMOC CAMPUS</span>
        </footer>
      </section>

      <section className="login-panel">
        <div className="login-form-wrap">
          <div className="login-kicker-row">
            <div className="login-kicker">WELCOME BACK</div>
            <Link className="login-public-back" to="/" aria-label="Back to public repository">
              <ArrowLeft size={18} aria-hidden="true" />
            </Link>
          </div>
          <div className="login-heading">
            <h2>{challenge ? "Enter your sign-in code" : "Sign in to your account"}</h2>
            <p>{challenge ? "Confirm it's you with the code we emailed." : "Pick up where your research left off."}</p>
          </div>

          <form className={`login-form${challenge ? " login-code-form" : ""}`} onSubmit={handleSubmit}>
            {challenge ? <>
              <input id="login-code" className="login-code-input" type="text" inputMode="numeric" autoComplete="one-time-code"
                pattern="[0-9]{6}" maxLength={6} value={code} autoFocus required aria-label="Six-digit sign-in code"
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="Enter 6-digit code" disabled={isSubmitting || isResending} />
              <div className="login-code-actions">
                <span className={`login-code-timer${secondsRemaining > 0 && secondsRemaining < 60 ? " is-warning" : ""}${secondsRemaining === 0 ? " is-expired" : ""}`} role="timer" aria-live="off">
                  {secondsRemaining > 0
                    ? `Code expires in ${String(Math.floor(secondsRemaining / 60)).padStart(2, "0")}:${String(secondsRemaining % 60).padStart(2, "0")}`
                    : "Code expired. Request a new code."}
                </span>
                <button type="button" className="forgot-password-link" onClick={resendCode} disabled={isSubmitting || isResending}>
                  {isResending ? "Sending code..." : "Resend code"}
                </button>
              </div>
            </> : <>
            <label htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="juan.delacruz@evsu.edu.ph"
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />

            <div className="password-label-row">
              <label htmlFor="login-password">Password</label>
            </div>
            <div className="password-field">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                className="password-toggle"
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                <PasswordEyeIcon visible={showPassword} />
              </button>
            </div>

            <div className="login-password-recovery"><Link className="forgot-password-link" to="/forgot-password">Forgot password?</Link></div>
            </>}

            {error && <NotificationMessage kind="error" message={error} onDismiss={() => setError("")} />}
            {success && <NotificationMessage kind="success" message={success} onDismiss={() => setSuccess("")} />}

            <button className="login-submit" type="submit" disabled={isSubmitting || isResending || (Boolean(challenge) && secondsRemaining === 0)} aria-busy={isSubmitting}>
              <span role="status" aria-live="polite">{isSubmitting ? (challenge ? "Verifying..." : "Signing in...") : (challenge ? "Verify code" : "Sign in")}</span>
              {isSubmitting && <span className="login-spinner" aria-hidden="true" />}
              {!isSubmitting && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <div className="auth-links">
            <p className="auth-switch auth-switch-split">
              <span>New to the repository? <Link to="/register">Create an account</Link></span>
              {challenge && <button type="button" className="forgot-password-link login-change-account" disabled={isSubmitting || isResending} onClick={changeAccount}>
                Use a different account
              </button>}
            </p>
          </div>
        </div>
        <footer className="login-panel-footer">© 2026 EVSU Ormoc Campus</footer>
      </section>
    </main>
  );
}

export default LoginPage;

function PasswordEyeIcon({ visible }: { visible: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {visible && <path d="m4 4 16 16" />}
    </svg>
  );
}
