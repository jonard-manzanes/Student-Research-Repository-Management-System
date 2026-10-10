import { StudentStatus } from "./StudentUI";
import "./repository-details.css";

export function RepositoryMetadata({ authors, year, program, adviser, institutional = false, accessNote }: {
  authors: string[];
  year?: number | null;
  program?: string | null;
  adviser?: string | null;
  institutional?: boolean;
  accessNote?: string;
}) {
  const names = authors.map(name => name.trim()).filter(Boolean);
  return <div className="research-details-metadata">
    <div className="research-details-metadata-row">
      <span className="research-details-authors"><strong>Authors:</strong> {names.join(", ") || "Authors not recorded"}</span>
      <span>{year || "Year not recorded"}</span>
      <span>{program?.trim() || "Program not recorded"}</span>
      {institutional && <StudentStatus status="Institutional" />}
      {accessNote && <span>{accessNote}</span>}
    </div>
    <p className="research-details-adviser"><strong>Adviser:</strong> {adviser?.trim() || "Not recorded"}</p>
  </div>;
}
