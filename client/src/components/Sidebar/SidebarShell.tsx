import { NotificationMessage } from "../../components/Notifications";
import { useState, type ReactNode } from "react";
import { useAuth } from "../../hooks/useAuth";

export default function SidebarShell({
  title,
  children,
  showSignOut = true,
}: {
  title: string;
  children: ReactNode;
  showSignOut?: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const { signOut } = useAuth();

  function handleSignOut() {
    setSignOutError("");
    try {
      signOut();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : "Unable to sign out.");
    }
  }

  return (
    <div className={`sidebar-shell${menuOpen ? " menu-open" : ""}`}>
      <div className="sidebar-topline">
        <div className="sidebar-brand">
          <span className="brand-mark" aria-hidden="true">R</span>
          <span>Research Repository</span>
        </div>
        <button
          className="sidebar-menu-toggle"
          type="button"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          aria-controls="workspace-navigation"
          onClick={() => setMenuOpen((isOpen) => !isOpen)}
        >
          <span />
          <span />
          <span />
        </button>
      </div>
      <nav
        className="sidebar-nav"
        id="workspace-navigation"
        aria-label={`${title} navigation`}
        onClick={() => setMenuOpen(false)}
      >
        {children}
        {showSignOut && signOutError && <NotificationMessage kind="error" message={signOutError} onDismiss={() => setSignOutError("")} />}
        {showSignOut && (
          <button className="sidebar-signout" type="button" onClick={handleSignOut}>
            Sign out
          </button>
        )}
      </nav>
    </div>
  );
}
