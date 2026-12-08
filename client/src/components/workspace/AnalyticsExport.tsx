import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button, Modal } from '../ui';
import type { DepartmentAnalyticsData } from '../../types/departmentAnalytics';
import type { HeadQuery } from '../../types/headWorkspace';
import { analyticsExportSections, buildAnalyticsCsv, type AnalyticsExportSection } from '../../utils/analyticsExport';

export function AnalyticsExport({ data, query }: { data?: DepartmentAnalyticsData; query: HeadQuery }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<AnalyticsExportSection[]>(analyticsExportSections.map(section => section.id));
  const [error, setError] = useState('');
  function download() {
    if (!data || !selected.length) return;
    setError('');
    let url: string | undefined;
    let link: HTMLAnchorElement | undefined;
    try {
      const now = new Date();
      url = URL.createObjectURL(new Blob([buildAnalyticsCsv(data, selected, query, now)], { type: 'text/csv;charset=utf-8;' }));
      link = document.createElement('a');
      link.href = url;
      link.download = `department-analytics-${data.department.id}-${now.toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link); link.click(); setOpen(false);
    } catch { setError('Unable to export analytics. Please try again.'); }
    finally {
      link?.remove();
      if (url) { const downloadUrl = url; window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000); }
    }
  }
  return <>
    <Button variant="primary" disabled={!data} onClick={() => { setError(''); setOpen(true); }}><Download size={16} aria-hidden="true" />Export Data</Button>
    <Modal title="Export Analytics Data" open={open} onClose={() => setOpen(false)} closeIcon className="admin-modal analytics-export-modal"
      footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" disabled={!data || !selected.length} onClick={download}><Download size={16} aria-hidden="true" />Download CSV</Button></>}>
      <p className="head-note">Choose the data to export for {data?.department.name ?? 'your department'}. The export uses the current program, academic year and submission date filters.</p>
      <fieldset className="analytics-export-options"><legend>Data sections</legend>
        <label><input type="checkbox" checked={selected.length === analyticsExportSections.length} onChange={event => setSelected(event.target.checked ? analyticsExportSections.map(section => section.id) : [])} />Select all</label>
        {analyticsExportSections.map(section => <label key={section.id}><input type="checkbox" checked={selected.includes(section.id)} onChange={event => setSelected(previous => event.target.checked ? [...previous, section.id] : previous.filter(id => id !== section.id))} />{section.label}</label>)}
      </fieldset>
      <p className="head-note">Format: CSV (opens in Excel or Google Sheets). Unavailable metrics are left blank.</p>
      {!selected.length && <p role="status" className="head-note">Select at least one data section.</p>}
      {error && <p role="alert">{error}</p>}
    </Modal>
  </>;
}
