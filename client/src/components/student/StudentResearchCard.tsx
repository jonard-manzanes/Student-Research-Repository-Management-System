import type { ReactNode } from "react";
import { Link } from "react-router";
import { Card } from "../ui";
import { StudentStatus } from "./StudentUI";
import type { StudentResearchRecord } from "../../types/studentResearch";
import { studentResearchAccess } from "../../utils/studentResearch";

export function StudentResearchCard({ record, actionLabel, detailsTo, accessLabel, metadata, compact = false }: { record: StudentResearchRecord; actionLabel?: string; detailsTo?: string; accessLabel?: string; metadata?: ReactNode; compact?: boolean }) {
  const authors = (record.authors ?? []).map(author => author.trim()).filter(Boolean);
  const keywords = [...new Set((record.keywords ?? []).map(keyword => keyword.trim()).filter(Boolean))].slice(0, 3);
  const summary = [record.year, record.domain?.trim()].filter(value => value !== undefined && value !== null && value !== "");
  return (
    <Link className="student-research-link" to={detailsTo ?? "/explore/" + record.id} aria-label={"Open research: " + record.title}>
      <Card className="student-research-card">
        <div className="student-record-heading">
          <div>
            <h2 title={record.title}>{record.title}</h2>
            {!compact && summary.length > 0 && <p>{summary.join(" · ")}</p>}
          </div>
          {!compact && <StudentStatus status={accessLabel ?? studentResearchAccess(record)} />}
        </div>
        {authors.length > 0 && <p className="student-research-authors">
          {authors.slice(0, 3).join(" · ")}
          {authors.length > 3 && <span className="student-research-more"> +{authors.length - 3} more</span>}
        </p>}
        {compact ? <p className="student-research-program">{[record.year, record.program?.trim()].filter(value => value != null && value !== "").join(" · ") || "Research metadata unavailable"}</p> : record.program?.trim() && <p className="student-research-program">{record.program.trim()}</p>}
        {record.abstract?.trim() && <p className="student-research-preview">{record.abstract.trim()}</p>}
        {!compact && keywords.length > 0 && <ul className="student-research-keywords" aria-label="Research keywords">
          {keywords.map(keyword => <li key={keyword}>{keyword}</li>)}
        </ul>}
        {metadata}
        {actionLabel && <span className="student-research-action">{actionLabel}</span>}
      </Card>
    </Link>
  );
}
