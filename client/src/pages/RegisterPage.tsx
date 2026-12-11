import { NotificationMessage } from "../components/Notifications";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { getAcademicOptions, type AcademicOptions, register } from "../services/authService";
import { EMAIL_ERROR, isValidEmail } from "../auth/emailValidation";
import { validateNewPassword } from "../auth/passwordValidation";

import { AcademicFields } from "../components/AcademicFields";
import evsuLogo from '../assets/main_logo.png';
import evsuBuilding from '../assets/EVSU-Building-2048x1150.jpg';
import './login-page.css';

function RegisterPage() {
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState("");
  const [middleInitial, setMiddleInitial] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [academicOptions, setAcademicOptions] = useState<AcademicOptions | null>(null);
  const [departmentId, setDepartmentId] = useState("");
  const [programId, setProgramId] = useState("");
  const [optionsError, setOptionsError] = useState("");
  const [optionsAttempt, setOptionsAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    getAcademicOptions(controller.signal).then(setAcademicOptions).catch(error => {
      if (!controller.signal.aborted) setOptionsError(error instanceof Error ? error.message : "Unable to load academic options.");
    });
    return () => controller.abort();
  }, [optionsAttempt]);
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!isValidEmail(email)) {
      setError(EMAIL_ERROR);
      return;
    }

    const passwordError = validateNewPassword(password, confirmPassword);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    if (!academicOptions || !departmentId || !programId) { setError("Select your department and program."); return; }
    setIsSubmitting(true);
    try {
      const result = await register({
        first_name: firstName.trim(),
        middle_initial: middleInitial.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        password,
        department_id: Number(departmentId),
        program_id: Number(programId),
      });
      navigate("/login", {
        replace: true,
        state: { message: result.message || "Your account is ready. Sign in to continue." },
      });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to create your account.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="login-page login-campus register-page">
      <img className="login-scene-photo" src={evsuBuilding} alt="" aria-hidden="true" />
      <img className="login-scene-watermark" src={evsuLogo} alt="" aria-hidden="true" />
      <section className="login-intro" aria-label="University Research Repository">
        <div className="intro-topline">
          <img className="login-campus-logo" src={evsuLogo} alt="EVSU Research Repository logo" width={56} height={56} />
          <span>Research Repository</span>
        </div>
        <div className="intro-copy">
          <div className="eyebrow"><span /> STUDENT ACCESS</div>
          <h1>Manage your<br /><em>research work.</em></h1>
          <p>Create a student account to submit manuscripts and follow their review progress.</p>
        </div>
        <div className="intro-grid" aria-hidden="true" />
        <footer className="intro-footer">
          <span>STUDENT RESEARCH REPOSITORY</span>
          <span>EVSU · ORMOC CAMPUS</span>
        </footer>
      </section>

      <section className="login-panel">
        <div className="login-form-wrap">
          <div className="login-kicker">GET STARTED</div>
          <div className="login-heading">
            <h2>Create your account</h2>
            <p>Join the community and make space for your ideas.</p>
          </div>

          <form className="login-form register-form" onSubmit={handleSubmit}>
            <div className="name-fields">
              <div className="auth-field name-first">
                <label htmlFor="register-first-name">First name</label>
                <input
                  id="register-first-name"
                  type="text"
                  autoComplete="given-name"
                  placeholder="First name"
                  maxLength={100}
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                  required
                />
              </div>
              <div className="auth-field name-middle">
                <label htmlFor="register-middle-initial">Middle initial</label>
                <input id="register-middle-initial" type="text" autoComplete="additional-name" placeholder="M" maxLength={10} value={middleInitial} onChange={(event) => setMiddleInitial(event.target.value)} />
              </div>
              <div className="auth-field name-last">
                <label htmlFor="register-last-name">Last name</label>
                <input
                  id="register-last-name"
                  type="text"
                  autoComplete="family-name"
                  placeholder="Last name"
                  maxLength={100}
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                  required
                />
              </div>
            </div>

            {academicOptions ? <AcademicFields options={academicOptions} departmentId={departmentId} programId={programId} onDepartmentChange={setDepartmentId} onProgramChange={setProgramId} disabled={isSubmitting} idPrefix="register" /> : optionsError ? <div><NotificationMessage kind="error" message={optionsError} /><button type="button" onClick={() => { setOptionsError(""); setOptionsAttempt(value => value + 1); }}>Retry academic options</button></div> : <p role="status">Loading departments and programs...</p>}
            <label htmlFor="register-email">Email address</label>
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="juan.delacruz@evsu.edu.ph"
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />

            <div className="password-label-row">
              <label htmlFor="register-password">Password</label>
              <span className="password-hint">8+ characters, uppercase, lowercase, number, and special character</span>
            </div>
            <div className="password-field">
              <input
                id="register-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Create a password"
                minLength={8}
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

            <label className="confirm-label" htmlFor="register-confirm-password">Confirm password</label>
            <div className="password-field">
              <input
                id="register-confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Enter your password again"
                minLength={8}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
              <button
                className="password-toggle"
                type="button"
                onClick={() => setShowConfirmPassword((visible) => !visible)}
                aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
              >
                <PasswordEyeIcon visible={showConfirmPassword} />
              </button>
            </div>

            {error && <NotificationMessage kind="error" message={error} onDismiss={() => setError("")} />}

            <button className="login-submit" type="submit" disabled={isSubmitting || !academicOptions}>
              <span>{isSubmitting ? "Creating account..." : "Create account"}</span>
              {!isSubmitting && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <div className="auth-links">
            <p className="auth-switch auth-switch-split">
              <span>Already have an account? <Link to="/login">Sign in</Link></span>
              <Link to="/register/faculty">Are you a faculty member?</Link>
            </p>
          </div>
          <p className="auth-note">By creating an account, you agree to use the repository responsibly.</p>
        </div>
        <footer className="login-panel-footer">© 2026 EVSU Ormoc Campus</footer>
      </section>
    </main>
  );
}

export default RegisterPage;

function PasswordEyeIcon({ visible }: { visible: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {visible && <path d="m4 4 16 16" />}
    </svg>
  );
}
