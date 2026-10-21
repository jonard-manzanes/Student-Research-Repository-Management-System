import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { HeadPage } from '../../components/workspace/HeadUI';
import { HeadReportPreview } from '../../components/workspace/HeadReportPreview';
import { Button, Card } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useHeadResource } from '../../hooks/useHeadResource';
import { generateHeadReport, getHeadManuscripts, getHeadReportExport } from '../../services/headWorkspaceService';
import type { HeadResource } from '../../types/headWorkspace';
import type { ReportingPeriod, ResearchReportData, ResearchReportQuery, ResearchReportType } from '../../types/headReports';
import './reports.css';

const reportTypes: { value: ResearchReportType; label: string; description: string }[] = [
  { value: 'output', label: 'Research Output Report', description: 'Every manuscript in scope, with breakdowns by program, year, academic year and research domain.' },
  { value: 'accreditation', label: 'Accreditation Summary Report', description: 'The research output data under the EVSU institutional header, ready to submit as accreditation evidence.' },
  { value: 'workload', label: 'Adviser Workload Report', description: 'Assigned, pending and completed reviews, revision requests and average turnaround for each adviser.' },
  { value: 'review', label: 'Manuscript Review Report', description: "Each manuscript's review stage, revision requests, latest decision and final approval date." },
  { value: 'usage', label: 'Repository Usage Report', description: 'Views and downloads per manuscript, with the most accessed titles.' },
];
const missingDates = (query: ResearchReportQuery) => query.period === 'custom' && (!query.from || !query.to);
const fileSlug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function queryKey(query: ResearchReportQuery) {
  return JSON.stringify({ type: query.type, period: query.period || 'all', programId: query.programId || '', academicYear: query.academicYear || '', from: query.from || '', to: query.to || '' });
}
export default function Reports({ resource: supplied }: { resource?: HeadResource<ResearchReportData> }) {
  const { token } = useAuth();
  const [params, setParams] = useSearchParams();
  const type = reportTypes.some(row => row.value === params.get('type')) ? params.get('type') as ResearchReportType : 'accreditation';
  const period = (['all', 'current_year', 'previous_year', 'custom'].includes(params.get('period') || '') ? params.get('period') : params.has('from') || params.has('to') ? 'custom' : 'all') as ReportingPeriod;
  const programId = params.get('programId') || '', academicYear = params.get('academicYear') || '', from = params.get('from') || '', to = params.get('to') || '';
  const query: ResearchReportQuery = useMemo(() => ({ type, period, programId, academicYear, from, to }), [type, period, programId, academicYear, from, to]);
  const key = queryKey(query);
  const loadOptions = useCallback(async (signal: AbortSignal) => (await getHeadManuscripts(token, { pageSize: 1 }, signal)).filters, [token]);
  const suppliedOptions = useMemo(() => supplied ? { ...supplied, data: supplied.data?.filters } : undefined, [supplied]);
  const options = useHeadResource(loadOptions, suppliedOptions);
  const [storedReport, setReport] = useState<{ token: string | null; data: ResearchReportData }>();
  const report = storedReport?.token === token ? storedReport.data : undefined;
  const [generatedQuery, setGeneratedQuery] = useState<ResearchReportQuery>();
  const [generatedKey, setGeneratedKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState<'' | 'pdf' | 'xlsx'>('');
  const controller = useRef<AbortController | null>(null);
  const currentKey = useRef(key);
  // The first preview loads from the URL; later filter changes wait for Generate Report.
  const initialQuery = useRef(query);
  useEffect(() => { currentKey.current = key; }, [key]);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (supplied) return;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    const query = initialQuery.current, key = queryKey(query);
    void Promise.resolve().then(async () => {
      if (request.signal.aborted) return;
      setExporting(''); setError('');
      if (missingDates(query)) {
        setBusy(false); setError('Select both custom dates, then generate the report.');
        if (controller.current === request) controller.current = null;
        return;
      }
      setBusy(true);
      try {
        const result = await generateHeadReport(token, { ...query, page: 1 }, request.signal);
        if (request.signal.aborted) return;
        setReport({ token, data: result }); setGeneratedQuery(query); setGeneratedKey(key);
      } catch (failure) {
        if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not generate the report.');
      } finally {
        if (!request.signal.aborted) setBusy(false);
        if (controller.current === request) controller.current = null;
      }
    });
    return () => { request.abort(); controller.current?.abort(); };
  }, [token, supplied]);
  const stale = Boolean(report && generatedKey !== key);
  function update(name: keyof ResearchReportQuery, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value); else next.delete(name);
    if (name === 'from' || name === 'to') next.set('period', 'custom');
    if (name === 'period' && value !== 'custom') { next.delete('from'); next.delete('to'); }
    setParams(next, { replace: true });
  }
  async function generate(page?: number) {
    if (controller.current || exporting) return;
    if (page === undefined && missingDates(query)) { setError('Select both custom dates, then generate the report.'); return; }
    const request = new AbortController(); controller.current = request; setBusy(true); setError('');
    const filters = page === undefined ? query : generatedQuery!;
    const requestKey = page === undefined ? key : generatedKey;
    try {
      const result = await generateHeadReport(token, { ...filters, page: page ?? 1, ...(page !== undefined ? { reportId: report!.reportId } : {}) }, request.signal);
      if (currentKey.current !== requestKey || request.signal.aborted) return;
      setReport({ token, data: result }); setGeneratedQuery(filters); setGeneratedKey(requestKey);
    } catch (failure) { if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not generate the report.'); }
    finally { if (!request.signal.aborted) setBusy(false); if (controller.current === request) controller.current = null; }
  }
  async function download(format: 'pdf' | 'xlsx') {
    if (!report || !generatedQuery || stale || busy || exporting || controller.current) return;
    const request = new AbortController();controller.current = request;setExporting(format);setError('');
    const exportKey = key;
    try {
      const blob = await getHeadReportExport(token, { ...generatedQuery, reportId: report.reportId }, format, request.signal);
      if (currentKey.current !== exportKey || request.signal.aborted) return;
      const url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url;link.download = `${fileSlug(report.department.name) || 'department'}-${report.reportType}-report-${report.generatedAt.slice(0, 10)}.${format}`;
      document.body.append(link);link.click();link.remove();window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) { if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not export the report.'); }
    finally { if (!request.signal.aborted) setExporting('');if (controller.current === request) controller.current = null; }
  }
  return <div className="department-reports"><HeadPage title="Research Reports" description="Generate and export departmental research reports.">
    <Card className="head-report-generator"><form onSubmit={event => { event.preventDefault(); void generate(); }}>
      <div className="head-report-generator-grid">
        <div className="submit-field"><label htmlFor="report-type">Report Type</label><select id="report-type" aria-describedby="report-type-description" value={type} onChange={event => update('type', event.target.value)}>{reportTypes.map(row => <option value={row.value} key={row.value}>{row.label}</option>)}</select></div>
        <div className="submit-field"><label htmlFor="report-period">Reporting Period</label><select id="report-period" value={period} onChange={event => update('period', event.target.value)}><option value="all">All time</option><option value="current_year">This calendar year</option><option value="previous_year">Previous calendar year</option><option value="custom">Custom date range</option></select></div>
        <div className="submit-field"><label htmlFor="report-program">Program</label><select id="report-program" value={query.programId} onChange={event => update('programId', event.target.value)}><option value="">All programs</option>{options.data?.programs.map(program => <option value={program.id} key={program.id}>{program.name}</option>)}</select></div>
        <div className="head-report-generator-actions"><Button type="submit" variant="primary" disabled={busy || Boolean(exporting)}>{busy ? 'Generating…' : 'Generate Report'}</Button><Button type="button" variant="quiet" onClick={() => setParams({}, { replace: true })}>Clear Filters</Button></div>
      </div>
      <p id="report-type-description" className="head-report-type-description">{reportTypes.find(row => row.value === type)?.description}</p>
      <details className="head-report-advanced" open={period === 'custom' ? true : undefined}><summary>Advanced Filters{query.academicYear && ' · Academic year active'}</summary><div className="head-report-advanced-grid">
        <div className="submit-field"><label htmlFor="report-from">Custom start date</label><input id="report-from" type="date" value={query.from} onChange={event => update('from', event.target.value)} /></div>
        <div className="submit-field"><label htmlFor="report-to">Custom end date</label><input id="report-to" type="date" value={query.to} onChange={event => update('to', event.target.value)} /></div>
        <div className="submit-field"><label htmlFor="report-academic-year">Academic year</label><select id="report-academic-year" value={query.academicYear} disabled={!options.data?.academicYears.length} onChange={event => update('academicYear', event.target.value)}><option value="">All recorded years</option>{options.data?.academicYears.map(year => <option key={year}>{year}</option>)}</select></div>
      </div></details>
    </form></Card>
    {options.isLoading && <p className="head-note" role="status">Loading report filters…</p>}
    {options.error && <p className="head-report-error" role="alert">{options.error} <Button variant="quiet" onClick={options.onRetry}>Retry filters</Button></p>}
    {error && <p className="head-report-error" role="alert">{error} <Button variant="quiet" disabled={busy || Boolean(exporting)} onClick={() => void generate()}>Try again</Button></p>}
    {!report && !error && <p className="head-note" role="status">Loading report…</p>}
    {report && <HeadReportPreview report={report} stale={stale} busy={busy} exporting={exporting} onExport={format => void download(format)} onPage={page => void generate(page)} />}
  </HeadPage></div>;
}
