import { useEffect, useId, useRef, useState } from 'react';
import './expandable-abstract.css';

export function ExpandableAbstract({ text }: { text: string }) {
  return <AbstractText key={text} text={text} />;
}

function AbstractText({ text }: { text: string }) {
  const id = useId();
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const element = paragraph.current;
    if (!element) return;
    let active = true;
    function measure() {
      if (!active || !element || !element.clientWidth) return;
      const lineHeight = Number.parseFloat(window.getComputedStyle(element).lineHeight);
      setOverflows(element.scrollHeight > lineHeight * 4 + 1);
    }
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener('resize', measure);
    document.fonts?.ready.then(measure);
    document.fonts?.addEventListener('loadingdone', measure);
    return () => {
      active = false;
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      document.fonts?.removeEventListener('loadingdone', measure);
    };
  }, []);

  return <div className="expandable-abstract">
    <p id={id} ref={paragraph} className={`expandable-abstract-text${expanded ? '' : ' line-clamp-4'}`}>{text}</p>
    {overflows && <button type="button" className="expandable-abstract-toggle" aria-expanded={expanded}
      aria-controls={id} onClick={() => setExpanded(value => !value)}>{expanded ? 'Show less' : 'Show more'}</button>}
  </div>;
}
