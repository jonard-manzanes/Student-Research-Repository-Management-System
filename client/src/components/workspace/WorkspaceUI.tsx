import type { ReactNode } from "react";
import "./workspace-pages.css";

export function WorkspacePage({ title, description, action, children }: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="role-page">
      {(title || description) && <header className={`role-page-header${action ? ' role-page-header-with-action' : ''}`}>
        <div>
        {title && <h1>{title}</h1>}
        {description && <p>{description}</p>}
        </div>
        {action}
      </header>}
      {children}
    </div>
  );
}

export function WorkspaceStatus({ status }: { status: string }) {
  const tones: Record<string, string> = {
    Approved: "approved", Published: "approved", Archived: "draft",
    "In review": "in-review", "Under review": "in-review",
    "Pending review": "in-review", "Pending final review": "in-review",
    "Ready for final review": "in-review", "Awaiting adviser remarks": "draft",
    "Revision requested": "needs-attention",
  };
  return <span className={`status-badge status-${tones[status] ?? "draft"}`}>{status}</span>;
}

export function WorkspaceEmptyState({ title, description, action }: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return <div className="state-panel"><h3>{title}</h3><p>{description}</p>{action}</div>;
}
