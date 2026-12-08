import { useId, useRef, useState, type ReactNode } from 'react';

const labels = ['Overview', 'Similarity Check', 'Grammar Check'];

export function ManuscriptDetailTabs({ overview, similarity, grammar, aside }: { overview: ReactNode; similarity: ReactNode; grammar: ReactNode; aside?: ReactNode }) {
  const id = useId();
  const [active, setActive] = useState(0);
  const [visited, setVisited] = useState([0]);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  function select(index: number) {
    setActive(index);
    setVisited(previous => previous.includes(index) ? previous : [...previous, index]);
  }
  return <div className="head-detail-tabs">
    <div className="head-detail-tablist" role="tablist" aria-label="Manuscript details">
      {labels.map((label, index) => <button key={label} type="button" role="tab" id={`${id}-tab-${index}`} aria-controls={`${id}-panel-${index}`} aria-selected={active === index} tabIndex={active === index ? 0 : -1}
        ref={element => { buttons.current[index] = element; }} onClick={() => select(index)} onKeyDown={event => {
          const next = event.key === 'ArrowRight' ? (index + 1) % labels.length : event.key === 'ArrowLeft' ? (index + labels.length - 1) % labels.length : event.key === 'Home' ? 0 : event.key === 'End' ? labels.length - 1 : null;
          if (next === null) return;
          event.preventDefault(); select(next); buttons.current[next]?.focus();
        }}>{label}</button>)}
    </div>
    <div className={aside ? 'review-detail-grid' : undefined}>
      <div className="head-detail-tabcontent">
        {[overview, similarity, grammar].map((content, index) => <div key={labels[index]} className="head-detail-tabpanel" role="tabpanel" id={`${id}-panel-${index}`} aria-labelledby={`${id}-tab-${index}`} hidden={active !== index} tabIndex={0}>
          {visited.includes(index) ? content : null}
        </div>)}
      </div>
      {aside}
    </div>
  </div>;
}
