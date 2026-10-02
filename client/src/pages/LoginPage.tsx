import { useState, type FormEvent } from "react";
import {
  authenticate,
  mockAccounts,
  type AuthUser,
} from "../features/auth/auth";

export function LoginPage({ onLogin }: { onLogin: (user: AuthUser) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const user = authenticate(email, password);
    if (!user) {
      setError(
        "Those details didn't match a demo account. Check the email and password, then try again.",
      );
      return;
    }
    onLogin(user);
  }

  function signInAs(account: (typeof mockAccounts)[number]) {
    const { name, email: accountEmail, roleId } = account;
    onLogin({ name, email: accountEmail, roleId });
  }

  return (
    <main className="login-page">
      <section className="login-intro">
        <div className="intro-topline">
          <span className="brand-mark brand-mark-light" aria-hidden="true">
            R
          </span>
          <span>ResearchHub</span>
        </div>
        <div className="intro-copy">
          <div className="eyebrow">
            <span /> KNOWLEDGE, CONNECTED
          </div>
          <h1>
            Good research
            <br />
            starts <em>here.</em>
          </h1>
          <p>
            One thoughtful place to submit, review, discover, and preserve the
            work that moves us forward.
          </p>
        </div>
        <div className="intro-footer">
          <span>STUDENT RESEARCH REPOSITORY</span>
          <span>01 / 05</span>
        </div>
        <div className="intro-grid" aria-hidden="true" />
      </section>
      <section className="login-panel">
        <div className="login-form-wrap">
          <div className="login-heading">
            <span className="login-kicker">YOUR WORKSPACE AWAITS</span>
            <h2>Welcome back</h2>
            <p>Sign in with your institutional account.</p>
          </div>
          <form onSubmit={submit} className="login-form">
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              placeholder="you@university.edu"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError("");
              }}
              required
            />
            <div className="password-label-row">
              <label htmlFor="password">Password</label>
            </div>
            <div className="password-field">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError("");
                }}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}
            <button className="login-submit" type="submit">
              Sign in <span aria-hidden="true">→</span>
            </button>
          </form>
          <div className="demo-accounts">
            <div className="demo-title">
              <span>DEMO ACCESS</span>
              <span>Choose a role</span>
            </div>
            <div className="demo-list">
              {mockAccounts.map((account) => {
                const role = getRole(account.roleId);
                return (
                  <button
                    key={account.roleId}
                    className="demo-account"
                    type="button"
                    onClick={() => signInAs(account)}
                  >
                    <span className="demo-avatar">{role.initials}</span>
                    <span className="demo-account-copy">
                      <strong>{role.label}</strong>
                      <small>{account.email}</small>
                    </span>
                    <span className="demo-arrow" aria-hidden="true">
                      ↗
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <p className="login-footnote">
            Static demo sign-in · No external authentication
          </p>
        </div>
      </section>
    </main>
  );
}
