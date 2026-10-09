import type { ReactNode } from "react";
import "./student/student-pages.css";

type StudentPageProps = {
  title: string;
  description?: string;
  headerContent?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
};

export default function StudentPage({
  title,
  description,
  headerContent,
  action,
  children,
}: StudentPageProps) {
  return (
    <div className="student-page">
      <header className="student-page-header">
        <div>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
          {headerContent}
        </div>
        {action && <div className="student-page-actions">{action}</div>}
      </header>
      {children}
    </div>
  );
}
