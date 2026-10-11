import { NotificationMessage } from "../components/Notifications";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { register } from "../services/authService";
import { EVSU_EMAIL_ERROR, isEvsuEmail } from "../auth/emailValidation";

function RegisterPage() {
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!isEvsuEmail(email)) {
      setError(EVSU_EMAIL_ERROR);
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await register({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        password,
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
    <main className="login-page register-page">
      <section className="login-intro" aria-label="University Research Repository">
        <div className="intro-topline">
          <span className="brand-mark" aria-hidden="true">R</span>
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
          <span>02 / 02</span>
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
              <div className="auth-field">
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
              <div className="auth-field">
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

            <label htmlFor="register-email">Email address</label>
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="you@evsu.edu.ph"
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />

            <div className="password-label-row">
              <label htmlFor="register-password">Password</label>
              <span className="password-hint">At least 8 characters</span>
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
                {showPassword ? "HIDE" : "SHOW"}
              </button>
            </div>

            <label className="confirm-label" htmlFor="register-confirm-password">Confirm password</label>
            <input
              id="register-confirm-password"
              type="password"
              autoComplete="new-password"
              placeholder="Enter your password again"
              minLength={8}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
            />

            {error && <NotificationMessage kind="error" message={error} onDismiss={() => setError("")} />}

            <button className="login-submit" type="submit" disabled={isSubmitting}>
              <span>{isSubmitting ? "Creating account..." : "Create account"}</span>
              {!isSubmitting && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <p className="auth-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
          <p className="auth-note">By creating an account, you agree to use the repository responsibly.</p>
        </div>
      </section>
    </main>
  );
}

export default RegisterPage;
