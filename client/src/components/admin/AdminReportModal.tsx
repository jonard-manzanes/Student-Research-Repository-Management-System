import { useEffect, useRef, useState } from 'react';
import { Button, Modal } from '../ui';
import { AdminSelect } from './AdminUI';
import { AnalyticsFilters } from './AnalyticsFilters';
import { analyticsDateError } from '../../utils/adminAnalytics';
import { generateAdminReport, exportAdminReport } from '../../services/adminAnalyticsService';
import { adminReportTypes } from '../../types/adminAnalytics';
import type { AnalyticsFilters as Filters, AnalyticsOptions, AdminGeneratedReport } from '../../types/adminAnalytics';

export function AdminReportModal({token,initialFilters,options,onClose}: {
  token:string|null;initialFilters:Filters;options:AnalyticsOptions;onClose:()=>void;
}) {
  const [filters,setFilters] = useState({...initialFilters}),[type,setType] = useState('institution'),[format,setFormat] = useState<'pdf'|'csv'>('pdf');
  const [report,setReport] = useState<AdminGeneratedReport|null>(null),[pdfUrl,setPdfUrl] = useState(''),[busy,setBusy] = useState(false),[error,setError] = useState('');
  const controller = useRef<AbortController|null>(null),frame = useRef<HTMLIFrameElement>(null),container = useRef<HTMLDivElement>(null);
  const [pdfReady,setPdfReady] = useState(false);
  useEffect(()=>()=>controller.current?.abort(),[]);
  useEffect(()=>()=>{if(pdfUrl)URL.revokeObjectURL(pdfUrl);},[pdfUrl]);
  useEffect(()=>{
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    container.current?.querySelector<HTMLElement>('select')?.focus();
    const trap=(event:KeyboardEvent)=>{
      if(event.key!=='Tab')return;
      const elements=container.current?.closest('[role="dialog"]')?.querySelectorAll<HTMLElement>('button:not(:disabled),select:not(:disabled),input:not(:disabled),a[href],iframe');
      if(!elements?.length)return;
      const first=elements[0],last=elements[elements.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    };
    document.addEventListener('keydown',trap);
    return ()=>{document.removeEventListener('keydown',trap);previous?.focus();};
  },[]);
  function invalidate() { controller.current?.abort(); setBusy(false);setReport(null);setPdfUrl('');setPdfReady(false);setError(''); }
  async function generate() {
    if (busy || analyticsDateError(filters)) return;
    const request = new AbortController();controller.current?.abort();controller.current=request;
    setBusy(true);setError('');setReport(null);setPdfUrl('');setPdfReady(false);
    try {
      const result = await generateAdminReport(token,filters,type,request.signal);
      const blob = await exportAdminReport(token,result.id,'pdf',request.signal);
      if (!request.signal.aborted) {setReport(result);setPdfUrl(URL.createObjectURL(blob));}
    } catch (failure) {if(!request.signal.aborted)setError(failure instanceof Error?failure.message:'Unable to generate report.');}
    finally {if(!request.signal.aborted)setBusy(false);}
  }
  async function download() {
    if (!report || busy) return;
    setError('');setBusy(true);
    const request = new AbortController();controller.current=request;
    try {
      const blob = format==='pdf'?null:await exportAdminReport(token,report.id,'csv',request.signal);
      if (request.signal.aborted) return;
      const url = blob?URL.createObjectURL(blob):pdfUrl;
      const anchor = document.createElement('a');anchor.href=url;anchor.download=`evsu-${report.type}-${report.generatedAt.slice(0,10)}.${format}`;
      document.body.append(anchor);anchor.click();anchor.remove();
      if(blob)window.setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch (failure) {if(!request.signal.aborted)setError(failure instanceof Error?failure.message:'Unable to download report.');}
    finally {if(!request.signal.aborted)setBusy(false);}
  }
  return <Modal open closeIcon title="Generate Report" onClose={onClose} className="admin-modal admin-report-modal"
    footer={<><Button onClick={onClose}>Close</Button><Button disabled={busy||!!analyticsDateError(filters)} variant="primary" onClick={()=>void generate()}>{busy?'Preparing report…':report?'Regenerate preview':'Generate preview'}</Button></>}>
    <div ref={container}>
      <p className="head-note">Filters start with the current analytics selection. Generate a preview before printing or downloading. Report snapshots expire after 10 minutes.</p>
      <div className="admin-analytics-filters">
        <AdminSelect id="admin-report-type" label="Report type" value={type} onChange={v=>{invalidate();setType(v);}} options={adminReportTypes}/>
        <AdminSelect id="admin-report-format" label="Export format" value={format} onChange={v=>setFormat(v as 'pdf'|'csv')} options={[{value:'pdf',label:'PDF'},{value:'csv',label:'CSV'}]}/>
      </div>
      <AnalyticsFilters prefix="admin-report" value={filters} onChange={v=>{invalidate();setFilters(v);}} options={options}/>
      {error && <p role="alert" className="analytics-filter-error">{error} Use Generate preview to try again.</p>}
      {busy && <p role="status">Preparing the selected report…</p>}
      {report && <section className="admin-report-preview" aria-label="Generated report preview">
        <h3>{report.reportTitle}</h3><p>Generated {new Date(report.generatedAt).toLocaleString('en-PH')} · Figures are fixed for this preview.</p>
        <div className="analytics-report-actions"><Button disabled={busy} onClick={()=>void download()}>Download {format.toUpperCase()}</Button>
          <Button disabled={!pdfReady} onClick={()=>{try{frame.current?.contentWindow?.focus();frame.current?.contentWindow?.print();}catch{setError('Use Open PDF preview, then your browser’s Print command.');}}}>Print</Button>
          <a className="button button-quiet button-md" href={pdfUrl} target="_blank" rel="noreferrer">Open PDF preview</a>
        </div>
        <iframe ref={frame} title="EVSU generated report PDF preview" src={pdfUrl} onLoad={()=>setPdfReady(true)}/>
        <details><summary>Accessible report tables</summary>
          <h4>Eastern Visayas State University · Ormoc Campus</h4>
          <dl>{report.filters.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <ul>{report.summary.map(s=><li key={s.label}>{s.label}: {s.value}</li>)}</ul>
          {report.sections.map(section=><div key={section.title} className="analytics-table-scroll"><table className="analytics-performance-table"><caption>{section.title}</caption><thead><tr>{section.columns.map(c=><th scope="col" key={c}>{c}</th>)}</tr></thead>
            <tbody>{section.rows.map((row,i)=><tr key={i}>{row.map((value,j)=><td key={j}>{value}</td>)}</tr>)}{!section.rows.length&&<tr><td colSpan={section.columns.length}>No matching records.</td></tr>}</tbody></table></div>)}
          <ul>{report.notes.map(note=><li key={note}>{note}</li>)}</ul>
        </details>
      </section>}
    </div>
  </Modal>;
}
