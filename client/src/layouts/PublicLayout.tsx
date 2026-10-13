import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { Menu, X } from "lucide-react";
import "../pages/public/repository.css";

const links = [
  { label: "Home", to: "/", end: true },
  { label: "Browse Research", to: "/explore" },
  { label: "Advanced Search", to: "/search" },
  { label: "QR Verification", to: "/verify" },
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
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  return <div className="public-shell">
    <a className="public-skip-link" href="#public-content">Skip to content</a>
    <header className="public-header">
      <div className="public-container public-header-inner">
        {/* No EVSU logo file exists in the project yet; the workspace brand mark stands in for it. */}
        <Link to="/" className="public-brand" aria-label="EVSU Research Repository home">
          <span className="public-brand-mark" aria-hidden="true">R</span>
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
      <Outlet key={location.pathname} />
    </main>

    <footer className="public-footer">
      <div className="public-container public-footer-inner">
        <div>
          <strong>Eastern Visayas State University – Ormoc Campus</strong>
          <p>Research Repository</p>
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
