import { useState } from "react";
import { Link } from "react-router";
import { Button } from "../ui";
import { getManuscriptKeywords } from "../../utils/manuscriptDetail";
import "./repository-details.css";

export function ManuscriptResearch({ abstract, keywords, repository = false, keywordTo }: { abstract: string | null; keywords: string | null; repository?: boolean; keywordTo?: (keyword: string) => string }) {
  const [expanded, setExpanded] = useState(false);
  const text = abstract?.trim() || "";
  const isLong = text.length > 600;
  const boundary = text.lastIndexOf(" ", 600);
  const excerpt = text.slice(0, boundary > 450 ? boundary : 600).trimEnd();
  const tags = getManuscriptKeywords(keywords);
  if (repository && !text && !tags.length) return <div className="research-details-abstract"><p>No abstract or keywords available.</p></div>;
  if (repository) return <div className="research-details-abstract">
    <p id="manuscript-abstract">{text ? isLong && !expanded ? excerpt + "…" : text : "No abstract available."}</p>
    {isLong && <Button variant="quiet" size="sm" className="manuscript-abstract-toggle" aria-expanded={expanded} aria-controls="manuscript-abstract" onClick={() => setExpanded(value => !value)}>{expanded ? "Show Less" : "Show More"}</Button>}
    {tags.length > 0 && <ul className="manuscript-keywords" aria-label="Keywords">{tags.map(tag => <li key={tag}>{keywordTo ? <Link to={keywordTo(tag)}>{tag}</Link> : tag}</li>)}</ul>}
  </div>;
  return <div className="manuscript-research-info">
    <h3>Abstract</h3>
    <p id="manuscript-abstract">{text ? isLong && !expanded ? excerpt + "…" : text : "No abstract provided."}</p>
    {isLong && <Button variant="quiet" size="sm" className="manuscript-abstract-toggle" aria-expanded={expanded} aria-controls="manuscript-abstract" onClick={() => setExpanded(value => !value)}>{expanded ? "Show Less" : "Show More"}</Button>}
    <h3>Keywords</h3>
    {tags.length ? <ul className="manuscript-keywords" aria-label="Keywords">{tags.map(tag => <li key={tag}>{tag}</li>)}</ul> : <p>No keywords provided.</p>}
  </div>;
}
