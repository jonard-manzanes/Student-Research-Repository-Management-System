import { NotificationMessage } from "../../components/Notifications";
import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../../hooks/useAuth";
import { Button, Modal } from "../ui";
import repositoryLogo from "../../assets/main_logo.png";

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
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const [signOutError, setSignOutError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { signOut } = useAuth();

  function handleSignOut() {
    setConfirmOpen(false);
    setSignOutError("");
    try {
      signOut();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : "Unable to sign out.");
    }
  }

  return (
    <div className={`sidebar-shell${menuOpen ? " menu-open" : ""}`} onKeyDown={event => {
      if (event.key === "Escape" && menuOpen) {
        setMenuOpen(false);
        menuToggleRef.current?.focus();
      }
    }}>
      <div className="sidebar-topline">
        <div className="sidebar-brand">
          <img className="sidebar-repository-logo" src={repositoryLogo} alt="EVSU Research Repository logo" width={36} height={36} />
          <span className="sidebar-brand-copy"><span className="sidebar-university">EVSU</span><span>Research Repository</span></span>
        </div>
        <button
          className="sidebar-menu-toggle"
          ref={menuToggleRef}
          type="button"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          aria-controls="workspace-navigation-panel"
          onClick={() => setMenuOpen((isOpen) => !isOpen)}
        >
          <span />
          <span />
          <span />
        </button>
      </div>
      <div className="sidebar-body" id="workspace-navigation-panel">
      <nav
        className="sidebar-nav"
        id="workspace-navigation"
        aria-label={`${title} navigation`}
        onClick={() => setMenuOpen(false)}
      >
        {children}
      </nav>
      <div className="sidebar-footer">
        {showSignOut && signOutError && <NotificationMessage kind="error" message={signOutError} onDismiss={() => setSignOutError("")} />}
        {showSignOut && (
          <button className="sidebar-signout" type="button" aria-haspopup="dialog" onClick={() => setConfirmOpen(true)}>
            Sign out
          </button>
        )}
      </div>
      </div>
      {/* Portal: the sticky mobile sidebar creates a stacking context that would trap the overlay. */}
      {confirmOpen && createPortal(
        <Modal title="Sign out?" open onClose={() => setConfirmOpen(false)}
          footer={<>
            <Button type="button" variant="secondary" onClick={() => setConfirmOpen(false)}>Cancel</Button>
            <Button type="button" variant="primary" onClick={handleSignOut}>Sign out</Button>
          </>}>
          <p>Are you sure you want to sign out?</p>
        </Modal>,
        document.body,
      )}
    </div>
  );
}
