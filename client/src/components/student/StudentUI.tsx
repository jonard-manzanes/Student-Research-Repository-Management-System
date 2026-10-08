import type { ReactNode } from "react";
import { Card } from "../ui";
export { default as StudentPage } from "../StudentPage";

export function StudentSection({
  title,
  description,
  action,
  children,
  className = "",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={`student-section ${className}`}>
      <div className="student-section-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export function StudentStatus({ status }: { status: string }) {
  const tones: Record<string, string> = {
    "In review": "in-review",
    "For revision": "needs-attention",
    Approved: "approved",
    Public: "approved",
    Institutional: "in-review",
  };
  return (
    <span className={`status-badge status-${tones[status] ?? "draft"}`}>
      {status}
    </span>
  );
}

export function StudentEmptyState({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="state-panel">
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
