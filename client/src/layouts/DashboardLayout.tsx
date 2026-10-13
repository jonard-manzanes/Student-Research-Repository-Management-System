import type { ReactNode } from "react";
import { Outlet } from "react-router";
import { useAuth } from "../hooks/useAuth";
import { useProfilePhoto } from "../hooks/useProfilePhoto";

type DashboardLayoutProps = {
  roleLabel: string;
  sidebar: ReactNode;
  className?: string;
};

export default function DashboardLayout({
  roleLabel,
  sidebar,
  className = "",
}: DashboardLayoutProps) {
  const { user } = useAuth();
  const photoUrl = useProfilePhoto(); // Reloads when the profile page saves a new photo.

  return (
    <div className={`workspace ${className}`}>
      <aside className="workspace-sidebar">{sidebar}</aside>
      <main className="workspace-main">
        <header className="workspace-header">
          <div>
            <span className="workspace-role">{roleLabel} workspace</span>
          </div>
          <div className="workspace-profile">
            <span className="profile-avatar" aria-hidden="true">
              {photoUrl ? <img className="profile-avatar-image" src={photoUrl} alt="" />
                : user ? `${user.first_name?.[0] ?? ""}${user.last_name?.[0] ?? ""}`.toUpperCase() : ""}
            </span>
            <div className="profile-details">
              <span className="profile-name">
                {user ? `${user.first_name} ${user.last_name}` : ""}
              </span>
              <span className="profile-email">
                {user ? `${user.email}` : ""}
              </span>
            </div>
          </div>
        </header>
        <section className="workspace-content">
          <Outlet />
        </section>
      </main>
    </div>
  );
}
