import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { Button } from "../components/ui";
import "../pages/public/repository.css";

const links = [
  { label: "Home", to: "/", end: true },
  { label: "Explore Research", to: "/explore" },
  { label: "QR Verification", to: "/verify" },
  { label: "About", to: "/about" },
];
function PublicLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      {links.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            `repository-nav-link ${isActive ? "repository-nav-active" : ""}`
          }
        >
          <span className="repository-nav-label">{item.label}</span>
        </NavLink>
      ))}
    </>
  );
}
export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  return (
    <div className="repository-shell">
      <a className="repository-skip-link" href="#public-content">
        Skip to content
      </a>
      <header className="repository-header">
        <div className="repository-container repository-header-inner">
          <Link
            to="/"
            className="repository-brand"
            aria-label="Research Repository home"
          >
            <span aria-hidden="true">R</span>
            <div>
              Research Repository<small>EVSU - Ormoc research archive</small>
            </div>
          </Link>
          <nav className="repository-desktop-nav" aria-label="Main navigation">
            <PublicLinks />
          </nav>
          <Link
            className="button button-primary repository-desktop-login"
            to="/login"
          >
            Login
          </Link>
          <Button
            className="repository-menu-toggle"
            aria-label={open ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={open}
            aria-controls="public-mobile-navigation"
            onClick={() => setOpen(!open)}
          >
            <span aria-hidden="true">{open ? "×" : "☰"}</span>
          </Button>
        </div>
        {open && (
          <nav
            id="public-mobile-navigation"
            className="repository-mobile-nav repository-container"
            aria-label="Mobile navigation"
          >
            <PublicLinks onNavigate={() => setOpen(false)} />
            <Link
              className="button button-primary"
              to="/login"
              onClick={() => setOpen(false)}
            >
              Login
            </Link>
          </nav>
        )}
      </header>
      <main id="public-content" tabIndex={-1}>
        <Outlet key={location.pathname} />
      </main>
      <footer className="repository-footer">
        <div className="repository-container">
          <div className="repository-footer-top">
            <div>
              <strong>University Research Repository</strong>
              <p>Preserving knowledge. Connecting our research community.</p>
            </div>
            <nav aria-label="Footer navigation">
              {links.map((item) => (
                <Link key={item.to} to={item.to}>
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="repository-footer-bottom">
            <span>
              © {new Date().getFullYear()} University Research Repository
            </span>
            <span>Frontend preview · Sample research data</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
