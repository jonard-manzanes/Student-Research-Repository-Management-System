import type { ReactNode } from "react";
import "./student/student-pages.css";

type StudentPageProps = {
  title: string;
  description: string;
  action?: ReactNode;
  children: ReactNode;
};

export default function StudentPage({
  title,
  description,
  action,
  children,
}: StudentPageProps) {
  return (
    <div className="student-page">
      <header className="student-page-header">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {action && <div className="student-page-actions">{action}</div>}
      </header>
      {children}
    </div>
  );
}
