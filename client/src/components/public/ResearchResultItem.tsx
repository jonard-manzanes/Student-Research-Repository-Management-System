import { useId } from "react";
import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import type { PublicResearchRecord } from "../../types/publicResearch";

type ResearchResult = Pick<PublicResearchRecord, "id" | "title" | "authors" | "year" | "department" | "program" | "abstract" | "keywords"> &
  Partial<Pick<PublicResearchRecord, "historical">>;

/** Academic catalog entry shared by Home, Browse, Advanced Search and Related Research. */
export function ResearchResultItem({ record, headingLevel = 3, showKeywords = true, maxKeywords = 4 }: {
  record: ResearchResult; headingLevel?: 2 | 3; showKeywords?: boolean; maxKeywords?: number;
}) {
  const titleId = useId();
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const url = `/explore/${encodeURIComponent(record.id)}`;
  const keywords = record.keywords.slice(0, maxKeywords);
  return <article className="public-result" aria-labelledby={titleId}>
    <Heading id={titleId} className="public-result-title"><Link to={url}>{record.title}</Link></Heading>
    <p className="public-result-byline">{record.authors.join(", ") || "Authors not recorded"} · {record.year ?? "Year not recorded"}</p>
    <p className="public-result-meta">
      {record.department} · {record.program}
      {record.historical && <> · <span className="public-result-historical">Historical record</span></>}
    </p>
    <p className="public-result-abstract">{record.abstract}</p>
    {showKeywords && keywords.length > 0 && <p className="public-result-keywords"><span>Keywords:</span> {keywords.join(", ")}</p>}
    <Link className="public-text-link" to={url} aria-label={`View research: ${record.title}`}>
      View Research <ArrowRight size={14} aria-hidden="true" />
    </Link>
  </article>;
}

export function ResearchResultList({ records, headingLevel, label }: {
  records: ResearchResult[]; headingLevel?: 2 | 3; label: string;
}) {
  return <ol className="public-result-list" aria-label={label}>
    {records.map(record => <li key={record.id}><ResearchResultItem record={record} headingLevel={headingLevel} /></li>)}
  </ol>;
}
