import { NotificationMessage } from "../components/Notifications";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router";
import { BookOpenCheck, Building2 } from "lucide-react";
import { getAcademicOptions, registerFaculty, type AcademicOptions } from "../services/authService";
import { EMAIL_ERROR, isValidEmail } from "../auth/emailValidation";
import { validateNewPassword } from "../auth/passwordValidation";

import evsuLogo from '../assets/main_logo.png';
import evsuBuilding from '../assets/EVSU-Building-2048x1150.jpg';
import './login-page.css';

function AdviserRegisterPage() {
  const { pathname } = useLocation();
  const role = pathname === "/register/head" ? "department_head" : pathname === "/register/adviser" ? "adviser" : null;
  const isHead = role === "department_head";
  const [firstName, setFirstName] = useState("");
  const [middleInitial, setMiddleInitial] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [verificationRequired, setVerificationRequired] = useState(true);

  const [academicOptions, setAcademicOptions] = useState<AcademicOptions | null>(null);
  const [departmentId, setDepartmentId] = useState("");
  const [optionsError, setOptionsError] = useState("");
  const [optionsAttempt, setOptionsAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    getAcademicOptions(controller.signal).then(setAcademicOptions).catch(error => {
      if (!controller.signal.aborted) setOptionsError(error instanceof Error ? error.message : "Unable to load departments.");
    });
    return () => controller.abort();
  }, [optionsAttempt]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!role) return;

    if (!isValidEmail(email)) {
      setError(EMAIL_ERROR);
      return;
    }
    const passwordError = validateNewPassword(password, confirmPassword);
    if (passwordError) {
      setError(passwordError);
      return;
    }
    if (!departmentId) { setError("Select your department."); return; }

    if (busy) return;
    setBusy(true);
    try {
      const result = await registerFaculty({ role, first_name: firstName.trim(), middle_initial: middleInitial.trim(), last_name: lastName.trim(), email: email.trim().toLowerCase(), password, department_id: Number(departmentId) });
      setVerificationRequired(result.data?.verification_required !== false);
      setSubmitted(true);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to submit your request."); }
    finally { setBusy(false); }
  }

  const departmentName = academicOptions?.departments.find(item => item.id === Number(departmentId))?.name;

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
          <div className="eyebrow"><span /> FACULTY ACCESS</div>
          <h1>Guide your<br /><em>students' research.</em></h1>
          <p>Register as an adviser or Department Head to support your department's research.</p>
        </div>
        <div className="intro-grid" aria-hidden="true" />
        <footer className="intro-footer">
          <span>STUDENT RESEARCH REPOSITORY</span>
          <span>EVSU · ORMOC CAMPUS</span>
        </footer>
      </section>

      <section className="login-panel">
        <div className="login-form-wrap">
          {!role ? <>
            <div className="login-kicker">FACULTY REGISTRATION</div>
            <div className="login-heading"><h2>Are you an adviser or a Department Head?</h2><p>Select your role to continue with registration.</p></div>
            <div className="faculty-role-choices" aria-label="Choose your faculty role">
              <Link className="faculty-role-card" to="/register/adviser">
                <BookOpenCheck className="faculty-role-icon" aria-hidden="true" />
                <strong>Adviser</strong>
                <span>Guide student research</span>
              </Link>
              <Link className="faculty-role-card" to="/register/head">
                <Building2 className="faculty-role-icon" aria-hidden="true" />
                <strong>Department Head</strong>
                <span>Lead department research</span>
              </Link>
            </div>
            <p className="auth-note">Adviser accounts require Department Head approval. Department Head accounts only require email verification.</p>
            <div className="auth-links"><p className="auth-switch"><Link to="/register" style={{ textDecoration: "underline", textUnderlineOffset: "3px" }}>Back to student registration</Link></p></div>
          </> : submitted ? <>
            <div className="login-kicker">{isHead ? "ACCOUNT CREATED" : "REQUEST SENT"}</div>
            <div className="login-heading">
              <h2>{isHead ? "Verify your email" : "Awaiting approval"}</h2>
              <p>{isHead ? "Check your email and open the verification link. Once verified, you can sign in to your Department Head account." : <>{verificationRequired ? "Check your email to verify your account first. " : ""}Your account request is awaiting approval by the Department Head{departmentName ? ' of ' + departmentName : ''}. After approval, you can sign in with <strong>{email.trim().toLowerCase()}</strong>.</>}</p>
            </div>
            <Link className="login-submit" to="/login" style={{ textDecoration: "none" }}>
              <span>Back to sign in</span>
              <span aria-hidden="true">→</span>
            </Link>
          </> : <>
          <div className="login-kicker">{isHead ? "DEPARTMENT HEAD REGISTRATION" : "ADVISER REGISTRATION"}</div>
          <div className="login-heading">
            <h2>{isHead ? "Create a Department Head account" : "Request an adviser account"}</h2>
            <p>{isHead ? "Verify your email after registration to start using your account." : "Your Department Head will review your request."}{" "}<Link to="/register/faculty">Change role</Link></p>
          </div>

          <form className="login-form register-form" onSubmit={handleSubmit}>
            <div className="name-fields">
              <div className="auth-field name-first">
                <label htmlFor="adviser-first-name">First name</label>
                <input
                  id="adviser-first-name"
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
                <label htmlFor="adviser-middle-initial">Middle initial</label>
                <input id="adviser-middle-initial" type="text" autoComplete="additional-name" placeholder="M" maxLength={10} value={middleInitial} onChange={(event) => setMiddleInitial(event.target.value)} />
              </div>
              <div className="auth-field name-last">
                <label htmlFor="adviser-last-name">Last name</label>
                <input
                  id="adviser-last-name"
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

            {academicOptions ? <div className="academic-fields" style={{ gridTemplateColumns: "1fr" }}>
              <div className="auth-field"><label htmlFor="adviser-department">Department</label>
                <select id="adviser-department" value={departmentId} onChange={event => setDepartmentId(event.target.value)} required>
                  <option value="">Select department</option>
                  {academicOptions.departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select></div>
            </div> : optionsError ? <div><NotificationMessage kind="error" message={optionsError} /><button type="button" onClick={() => { setOptionsError(""); setOptionsAttempt(value => value + 1); }}>Retry loading departments</button></div> : <p role="status">Loading departments...</p>}
            <label htmlFor="adviser-email" style={{ marginTop: 8 }}>Email address</label>
            <input
              id="adviser-email"
              type="email"
              autoComplete="email"
              placeholder="juan.delacruz@evsu.edu.ph"
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />

            <div className="password-label-row">
              <label htmlFor="adviser-password">Password</label>
              <span className="password-hint">8+ characters, uppercase, lowercase, number, and special character</span>
            </div>
            <div className="password-field">
              <input
                id="adviser-password"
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

            <label className="confirm-label" htmlFor="adviser-confirm-password">Confirm password</label>
            <div className="password-field">
              <input
                id="adviser-confirm-password"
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

            <button className="login-submit" type="submit" disabled={busy || !academicOptions}>
              <span>Submit request</span>
              <span aria-hidden="true">→</span>
            </button>
          </form>

          <div className="auth-links">
            <p className="auth-switch auth-switch-split">
              <span>Already have an account? <Link to="/login">Sign in</Link></span>
              <Link to="/register">Are you a student?</Link>
            </p>
          </div>
          <p className="auth-note">{isHead ? "Department Head accounts are activated after email verification." : "Adviser accounts are activated after Department Head approval."}</p>
          </>}
        </div>
        <footer className="login-panel-footer">© 2026 EVSU Ormoc Campus</footer>
      </section>
    </main>
  );
}

export default AdviserRegisterPage;

function PasswordEyeIcon({ visible }: { visible: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {visible && <path d="m4 4 16 16" />}
    </svg>
  );
}
