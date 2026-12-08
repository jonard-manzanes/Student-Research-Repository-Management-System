import type { ReactNode } from 'react';
import type { ResearchCitation as Citation } from '../../types/researchCitation';
import { StudentSection } from './StudentUI';
import { ManuscriptResearch } from './ManuscriptResearch';
import { ResearchCitation } from './ResearchCitation';
import './repository-record.css';

export function RepositoryRecordContent({ document, abstract, keywords, citation, additional }: {
  document: ReactNode; abstract: string | null; keywords: string | null; citation: Citation; additional?: ReactNode;
}) {
  return <div className="repository-record-grid">
    <div className="repository-record-document">{document}</div>
    <aside className="repository-record-information">
      <StudentSection title="Abstract and keywords"><ManuscriptResearch repository abstract={abstract} keywords={keywords} /></StudentSection>
      <ResearchCitation citation={citation} />
      {additional}
    </aside>
  </div>;
}
