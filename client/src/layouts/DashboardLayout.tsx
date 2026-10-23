import type { ReactNode } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { navigationConfig } from "../config/navigation";
import { useAuth } from "../hooks/useAuth";
import { useProfilePhoto } from "../hooks/useProfilePhoto";
import "./dashboard-layout.css";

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
  const { pathname } = useLocation();
  const config = Object.values(navigationConfig).find(item => item.title === roleLabel);
  const currentItem = config?.items.find(item => item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(item.to + "/"));
  const basePath = config?.items[0]?.to ?? "";
  const isDetailPage = Boolean(currentItem && pathname !== currentItem.to);
  const detailTitle = currentItem?.to.endsWith('/repository') ? 'Research Details'
    : currentItem?.to.endsWith('/advisees') ? 'Advisee Details' : 'Manuscript Details';
  const pageTitle = currentItem
    ? isDetailPage ? detailTitle : currentItem.label
    : pathname.endsWith("/revisions") ? "Revision Requests"
    : pathname.endsWith("/versions") ? "Versions"
    : pathname.endsWith("/approvals") ? "Pending final approvals"
    : pathname.endsWith("/profile") ? "My Profile" : roleLabel + " workspace";

  const breadcrumbs = isDetailPage && currentItem
    ? [{ label: currentItem.label, to: currentItem.to }, { label: pageTitle }]
    : [{ label: pageTitle }];
  const fullName = user ? `${user.first_name} ${user.last_name}`.trim() : 'My profile';

  return (
    <div className={`workspace dashboard-workspace ${className}`}>
      <aside className="workspace-sidebar" id="dashboard-sidebar">{sidebar}</aside>
      <main className="workspace-main">
        <header className="workspace-header">
          <div className="workspace-heading">
            <div className="workspace-location" aria-label="Current page">
              <span className="workspace-role">{roleLabel}</span>
              <Breadcrumbs items={breadcrumbs} />
            </div>
          </div>
          <Link className="workspace-profile" to={`${basePath}/profile`} aria-label="Open my profile">
            <span className="profile-avatar" aria-hidden="true">
              {photoUrl ? <img className="profile-avatar-image" src={photoUrl} alt="" />
                : user ? `${user.first_name?.[0] ?? ""}${user.last_name?.[0] ?? ""}`.toUpperCase() : ""}
            </span>
            <div className="profile-details">
              <span className="profile-name" title={fullName}>
                {fullName}
              </span>
              <span className="profile-email" title={user?.email}>
                {user ? `${user.email}` : ""}
              </span>
            </div>
          </Link>
        </header>
        <section className="workspace-content">
          <Outlet />
        </section>
      </main>
    </div>
  );
}
