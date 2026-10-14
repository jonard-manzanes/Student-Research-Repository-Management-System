import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Button } from "../ui";
import { getManuscriptKeywords } from "../../utils/manuscriptDetail";
import "./repository-details.css";

export function ManuscriptResearch({ abstract, keywords, repository = false, keywordTo, clampAbstract = false }: { abstract: string | null; keywords: string | null; repository?: boolean; keywordTo?: (keyword: string) => string; clampAbstract?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const abstractRef = useRef<HTMLParagraphElement>(null);
  const [overflowsPreview, setOverflowsPreview] = useState<boolean | null>(null);
  const text = abstract?.trim() || "";
  const isLong = text.length > 600;
  useEffect(() => {
    const paragraph = abstractRef.current;
    if (!clampAbstract || !paragraph) return;
    function measure() {
      if (!paragraph || !paragraph.clientWidth) return;
      const lineHeight = Number.parseFloat(window.getComputedStyle(paragraph).lineHeight);
      setOverflowsPreview(paragraph.scrollHeight > lineHeight * 5 + 1);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(paragraph);
    return () => observer.disconnect();
  }, [clampAbstract, text]);
  const canExpand = clampAbstract ? overflowsPreview ?? isLong : isLong;
  const boundary = text.lastIndexOf(" ", 600);
  const excerpt = text.slice(0, boundary > 450 ? boundary : 600).trimEnd();
  const workflowAbstract = text ? clampAbstract || expanded || !isLong ? text : excerpt + "…" : "No abstract provided.";
  const tags = getManuscriptKeywords(keywords);
  if (repository && !text && !tags.length) return <div className="research-details-abstract"><p>No abstract or keywords available.</p></div>;
  if (repository) return <div className="research-details-abstract">
    <p id="manuscript-abstract">{text ? isLong && !expanded ? excerpt + "…" : text : "No abstract available."}</p>
    {isLong && <Button variant="quiet" size="sm" className="manuscript-abstract-toggle" aria-expanded={expanded} aria-controls="manuscript-abstract" onClick={() => setExpanded(value => !value)}>{expanded ? "Show Less" : "Show More"}</Button>}
    {tags.length > 0 && <ul className="manuscript-keywords" aria-label="Keywords">{tags.map(tag => <li key={tag}>{keywordTo ? <Link to={keywordTo(tag)}>{tag}</Link> : tag}</li>)}</ul>}
  </div>;
  return <div className="manuscript-research-info">
    <h3>Abstract</h3>
    <p id="manuscript-abstract" ref={abstractRef} className={clampAbstract && !expanded ? "manuscript-abstract-clamped" : undefined}>{workflowAbstract}</p>
    {canExpand && <Button variant="quiet" size="sm" className="manuscript-abstract-toggle" aria-expanded={expanded} aria-controls="manuscript-abstract" onClick={() => setExpanded(value => !value)}>{expanded ? "Show Less" : "Show More"}</Button>}
    <h3>Keywords</h3>
    {tags.length ? <ul className="manuscript-keywords" aria-label="Keywords">{tags.map(tag => <li key={tag}>{tag}</li>)}</ul> : <p>No keywords provided.</p>}
  </div>;
}
