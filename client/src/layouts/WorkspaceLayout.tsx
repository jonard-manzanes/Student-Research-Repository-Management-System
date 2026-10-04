import { useState, type ReactNode } from "react";
import { Outlet } from "react-router";
import { useAuth } from "../auth/useAuth";

type WorkspaceLayoutProps = {
  roleLabel: string;
  sidebar: ReactNode;
};

export default function WorkspaceLayout({ roleLabel, sidebar }: WorkspaceLayoutProps) {
  const { user, signOut } = useAuth();
  const [error, setError] = useState("");

  function handleSignOut() {
    setError("");
    try {
      signOut();
    } catch (signOutError) {
      setError(signOutError instanceof Error ? signOutError.message : "Unable to sign out.");
    }
  }

  return (
    <div className="workspace">
      <aside className="workspace-sidebar">{sidebar}</aside>
      <main className="workspace-main">
        <header className="workspace-header">
          <div>
            <span className="workspace-role">{roleLabel} workspace</span>
            <span className="workspace-user">
              {user ? `${user.first_name} ${user.last_name}` : ""}
            </span>
          </div>
          <button className="workspace-signout" type="button" onClick={handleSignOut}>
            Sign out
          </button>
        </header>
        {error && <p className="workspace-error" role="alert">{error}</p>}
        <section className="workspace-content">
          <Outlet />
        </section>
      </main>
    </div>
  );
}
