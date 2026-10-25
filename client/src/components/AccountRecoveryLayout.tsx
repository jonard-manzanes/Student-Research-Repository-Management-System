import type { ReactNode } from 'react';
import { Link } from 'react-router';
import evsuLogo from '../assets/main_logo.png';
import evsuBuilding from '../assets/EVSU-Building-2048x1150.jpg';
import '../pages/login-page.css';

// Shared campus shell for the forgot-password, reset-password and verify-email pages.
export default function AccountRecoveryLayout({ title, subtitle, kicker = 'ACCOUNT RECOVERY', hideBackLink = false, children }: { title: string; subtitle: string; kicker?: string; hideBackLink?: boolean; children: ReactNode }) {
  return <main className="login-page login-campus forgot-password-page">
    <img className="login-scene-photo" src={evsuBuilding} alt="" aria-hidden="true" />
    <img className="login-scene-watermark" src={evsuLogo} alt="" aria-hidden="true" />
    <section className="login-intro" aria-label="EVSU Ormoc Campus Research Repository">
      <div className="intro-topline">
        <img className="login-campus-logo" src={evsuLogo} alt="EVSU Research Repository logo" width={56} height={56} />
        <span>Research Repository</span>
      </div>
      <div className="intro-copy">
        <div className="eyebrow">EVSU ORMOC CAMPUS · RESEARCH REPOSITORY</div>
        <h1>Get back to<br /><em>your research.</em></h1>
        <p>Manage access to your university research account.</p>
      </div>
      <footer className="intro-footer"><span>STUDENT RESEARCH REPOSITORY</span><span>EVSU · ORMOC CAMPUS</span></footer>
    </section>
    <section className="login-panel">
      <div className="login-form-wrap">
        <div className="login-kicker">{kicker}</div>
        <div className="login-heading">
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        {children}
        {!hideBackLink && <p className="auth-switch"><Link to="/login">Back to sign in</Link></p>}
      </div>
      <footer className="login-panel-footer">© 2026 EVSU Ormoc Campus</footer>
    </section>
  </main>;
}
