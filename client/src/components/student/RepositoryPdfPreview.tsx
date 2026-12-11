import { useEffect, useEffectEvent } from 'react';
import { Button, Card, LoadingState } from '../ui';
import { FlipbookViewer } from '../workspace/FlipbookViewer';
import { useManuscriptPdf } from '../../hooks/useManuscriptPdf';
import './repository-record.css';

export function RepositoryPdfPreview({ token, manuscriptId, fileName, version, loadFile, showFileName = false, showFlipbook = false }: {
  token: string | null; manuscriptId: number; fileName: string | null; version?: number;
  loadFile: (token: string | null, manuscriptId: number, signal?: AbortSignal, version?: number) => Promise<Blob>;
  showFileName?: boolean; showFlipbook?: boolean;
}) {
  const pdf = useManuscriptPdf(token, manuscriptId, fileName ?? '', version, loadFile);
  const preview = useEffectEvent(() => { void pdf.loadPdf('preview'); });
  useEffect(() => {
    if (!token || !fileName) return;
    let active = true;
    void Promise.resolve().then(() => { if (active) preview(); });
    return () => { active = false; };
  }, [token, manuscriptId, fileName, version, loadFile]);
  return <Card className="student-section repository-pdf-card">
    <div className="repository-pdf-heading">
      <div><h2>PDF manuscript</h2>{showFileName && fileName ? <p>{fileName}</p> : !fileName ? <p>No PDF recorded</p> : null}</div>
      {fileName && <Button size="sm" className="repository-pdf-download" disabled={pdf.loading !== null} onClick={() => void pdf.loadPdf('download')}>Download PDF</Button>}
    </div>
    {!fileName ? <p className="head-note">No PDF is recorded for this research.</p> : pdf.previewUrl ? showFlipbook
      ? <FlipbookViewer file={pdf.previewUrl} title={fileName} filename={fileName} />
      : <iframe className="repository-pdf-frame" src={pdf.previewUrl + '#toolbar=0&navpanes=0&view=FitH'} title={'PDF preview: ' + fileName} />
      : !pdf.error ? <div className="repository-pdf-loading"><LoadingState label="Loading PDF preview" /></div> : null}
    {pdf.error && <div className="repository-pdf-error"><p role="alert">{pdf.error}</p><Button size="sm" disabled={pdf.loading !== null} onClick={() => void pdf.loadPdf('preview')}>Retry PDF preview</Button></div>}
  </Card>;
}
