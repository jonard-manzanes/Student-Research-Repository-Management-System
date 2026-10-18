import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import repositoryLogo from "../assets/main_logo.png";
import { Menu, X } from "lucide-react";
import "../pages/public/repository.css";
import { createPublicRepository, loadPublicRepository } from '../services/publicRepositoryService';
import { PublicRepositoryContext } from '../contexts/PublicRepositoryContext';
import type { PublicResearchRecord } from '../types/publicResearch';

const links = [
  { label: "Home", to: "/", end: true },
  { label: "Browse Research", to: "/explore" },
  { label: "Advanced Search", to: "/search" },
  { label: "Verify", to: "/verify" },
  { label: "About", to: "/about" },
];

function PublicLinks({ onNavigate }: { onNavigate?: () => void }) {
  return <>
    {links.map(item => <NavLink key={item.to} to={item.to} end={item.end} onClick={onNavigate}
      className={({ isActive }) => "public-nav-link" + (isActive ? " public-nav-active" : "")}>{item.label}</NavLink>)}
    <Link className="public-sign-in" to="/login" onClick={onNavigate}>Sign In</Link>
  </>;
}

export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const [records, setRecords] = useState<PublicResearchRecord[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadPublicRepository(controller.signal).then(data => {
      if (!controller.signal.aborted) { setRecords(data); setError(''); }
    }).catch(() => {
      if (!controller.signal.aborted) setError('Could not load the public repository. Please try again.');
    });
    return () => controller.abort();
  }, [attempt, location.pathname]);
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  return <div className="public-shell">
    <a className="public-skip-link" href="#public-content">Skip to content</a>
    <header className="public-header">
      <div className="public-container public-header-inner">
        <Link to="/" className="public-brand" aria-label="EVSU Research Repository home">
          <img className="public-header-logo" src={repositoryLogo} alt="EVSU Research Repository logo" width={46} height={46} />
          <span className="public-brand-text"><span>Eastern Visayas State University</span><strong>Research Repository</strong></span>
        </Link>
        <nav className="public-nav" aria-label="Main navigation"><PublicLinks /></nav>
        <button type="button" className="public-menu-toggle" aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={open} aria-controls="public-mobile-navigation" onClick={() => setOpen(!open)}>
          {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        </button>
      </div>
      {open && <nav id="public-mobile-navigation" className="public-mobile-nav" aria-label="Mobile navigation">
        <div className="public-container"><PublicLinks onNavigate={() => setOpen(false)} /></div>
      </nav>}
    </header>

    <main id="public-content" tabIndex={-1} className="public-main">
      {error ? <div className="public-container public-page" role="alert"><p>{error}</p>
        <button className="public-button" onClick={() => { setError(''); setRecords(null); setAttempt(value => value + 1); }}>Retry</button></div>
        : records === null ? <p className="public-container public-page" role="status">Loading research repository…</p>
        : <PublicRepositoryContext.Provider value={createPublicRepository(records)}><Outlet key={location.pathname} /></PublicRepositoryContext.Provider>}
    </main>

    <footer className="public-footer">
      <div className="public-container public-footer-inner">
        <div className="public-footer-brand">
          <img className="public-footer-logo" src={repositoryLogo} alt="EVSU Research Repository logo" width={56} height={56} />
          <div>
          <strong>Eastern Visayas State University – Ormoc Campus</strong>
          <p>Research Repository</p>
          </div>
        </div>
        <nav aria-label="Footer navigation">
          {links.map(item => <Link key={item.to} to={item.to}>{item.label}</Link>)}
          <Link to="/login">Sign In</Link>
        </nav>
      </div>
      <div className="public-container public-footer-bottom">
        <span>© {new Date().getFullYear()} Eastern Visayas State University – Ormoc Campus. All rights reserved.</span>
      </div>
    </footer>
  </div>;
}
