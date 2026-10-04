import type { ReactNode } from "react";

export default function SidebarShell({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="sidebar-shell">
      <div className="sidebar-brand">
        <span className="brand-mark" aria-hidden="true">F</span>
        <span>Fieldnotes</span>
      </div>
      <div className="sidebar-role">{title}</div>
      <nav className="sidebar-nav" aria-label={`${title} navigation`}>
        {children}
      </nav>
    </div>
  );
}
