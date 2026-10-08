import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router";

const publicLinks = [
  { label: "Home", to: "/", end: true },
  { label: "Explore Research", to: "/explore" },
  { label: "QR Verification", to: "/verify" },
  { label: "About", to: "/about" },
];

function PublicLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      {publicLinks.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            `rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              isActive
                ? "bg-emerald-50 text-emerald-800"
                : "text-slate-600 hover:bg-slate-50 hover:text-emerald-800"
            }`
          }
        >
          {item.label}
        </NavLink>
      ))}
    </>
  );
}

export default function PublicLayout() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-900"
            to="/"
            aria-label="Research Repository home"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-emerald-700 text-lg font-bold text-white">
              R
            </span>
            <span>Research Repository</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
            <PublicLinks />
          </nav>

          <div className="hidden md:block">
            <Link
              className="inline-flex items-center justify-center rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
              to="/login"
            >
              Login
            </Link>
          </div>

          <button
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 md:hidden"
            type="button"
            aria-label={isMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={isMenuOpen}
            aria-controls="mobile-public-navigation"
            onClick={() => setIsMenuOpen((isOpen) => !isOpen)}
          >
            {isMenuOpen ? (
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="m18 6-12 12M6 6l12 12" />
              </svg>
            ) : (
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>

        {isMenuOpen && (
          <nav
            id="mobile-public-navigation"
            className="border-t border-slate-200 bg-white px-4 py-3 md:hidden"
            aria-label="Mobile navigation"
          >
            <div className="mx-auto flex max-w-6xl flex-col gap-1">
              <PublicLinks onNavigate={() => setIsMenuOpen(false)} />
              <Link
                className="mt-2 inline-flex items-center justify-center rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                to="/login"
                onClick={() => setIsMenuOpen(false)}
              >
                Login
              </Link>
            </div>
          </nav>
        )}
      </header>

      <main className="w-full flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="font-semibold text-slate-900">University Research Repository</p>
              <p className="mt-1 text-sm text-slate-500">
                Preserving and sharing university research.
              </p>
            </div>
            <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Footer navigation">
              {[...publicLinks, { label: "Login", to: "/login" }].map((item) => (
                <Link
                  key={item.to}
                  className="text-sm text-slate-600 hover:text-emerald-800"
                  to={item.to}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <p className="mt-6 border-t border-slate-100 pt-5 text-xs text-slate-500">
            © {new Date().getFullYear()} University Research Repository. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
