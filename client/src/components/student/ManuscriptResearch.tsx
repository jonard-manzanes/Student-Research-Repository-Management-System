import { useState } from "react";
import { Button } from "../ui";
import { getManuscriptKeywords } from "../../utils/manuscriptDetail";

export function ManuscriptResearch({ abstract, keywords }: { abstract: string | null; keywords: string | null }) {
  const [expanded, setExpanded] = useState(false);
  const text = abstract?.trim() || "";
  const isLong = text.length > 600;
  const boundary = text.lastIndexOf(" ", 600);
  const excerpt = text.slice(0, boundary > 450 ? boundary : 600).trimEnd();
  const tags = getManuscriptKeywords(keywords);
  return <div className="manuscript-research-info">
    <h3>Abstract</h3>
    <p id="manuscript-abstract">{text ? isLong && !expanded ? excerpt + "…" : text : "No abstract provided."}</p>
    {isLong && <Button variant="quiet" size="sm" className="manuscript-abstract-toggle" aria-expanded={expanded} aria-controls="manuscript-abstract" onClick={() => setExpanded(value => !value)}>{expanded ? "Show Less" : "Show More"}</Button>}
    <h3>Keywords</h3>
    {tags.length ? <ul className="manuscript-keywords" aria-label="Keywords">{tags.map(tag => <li key={tag}>{tag}</li>)}</ul> : <p>No keywords provided.</p>}
  </div>;
}
