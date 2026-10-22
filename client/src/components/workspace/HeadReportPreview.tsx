import type { ReportTable, ResearchReportData } from '../../types/headReports';
import { Button } from '../ui';
import { HeadSummary, HeadPaginationControls } from './HeadUI';

function ReportDetailTable({ table }: { table: ReportTable }) {
  const visibleColumns = table.columns.map((column, index) => ({ ...column, index })).filter(column => column.key !== 'research_domain');
  return <div className="head-table-scroll" role="region" aria-label={table.title} tabIndex={0}>
    <table className="head-report-table"><thead><tr>{visibleColumns.map(column => <th key={column.key} scope="col">{column.label}</th>)}</tr></thead>
      <tbody>{table.rows.map(row => <tr key={row.id}>{visibleColumns.map(column => {
        const cell = row.cells[column.index];
        return <td key={column.key}>{cell === null ? 'Not recorded' : typeof cell === 'number' ? cell.toLocaleString(undefined, { maximumFractionDigits: 2 }) : cell}</td>;
      })}</tr>)}</tbody>
    </table>
  </div>;
}
function appliedScope(report: ResearchReportData) {
  const programId = report.appliedFilters?.programId;
  const program = programId ? report.filters?.programs.find(row => String(row.id) === String(programId))?.name ?? 'Selected program' : 'All department programs';
  return `Program: ${program} · Research year: ${report.appliedFilters?.year || 'All research years'}`;
}
export function HeadReportPreview({ report, stale, busy, exporting, onExport, onPage }: {
  report: ResearchReportData; stale: boolean; busy: boolean; exporting: '' | 'pdf' | 'xlsx';
  onExport: (format: 'pdf' | 'xlsx') => void; onPage: (page: number) => void;
}) {
  return <section className="head-report-preview" aria-label="Generated report preview">
    <header className="head-report-preview-header"><div>
      {report.reportType === 'accreditation' && <p className="head-report-institution">Eastern Visayas State University · Ormoc Campus</p>}
      <h2>{report.reportTitle}</h2><p>{report.department.name} · {report.periodLabel} · Generated {new Date(report.generatedAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}</p>
      <p className="head-report-scope">{appliedScope(report)}</p>
    </div><div className="student-page-actions">
      <Button size="sm" variant="secondary" disabled={stale || busy || Boolean(exporting)} onClick={() => onExport('pdf')}>{exporting === 'pdf' ? 'Exporting PDF…' : 'Export PDF'}</Button>
      <Button size="sm" variant="secondary" disabled={stale || busy || Boolean(exporting)} onClick={() => onExport('xlsx')}>{exporting === 'xlsx' ? 'Exporting Excel…' : 'Export Excel'}</Button>
    </div></header>
    {stale && <p className="head-report-stale" role="status">{busy ? 'Updating report for the selected filters…' : 'The preview does not match the selected filters. Press Generate Report to update it.'}</p>}
    <HeadSummary items={report.metrics.map(metric => ({ label: metric.label, value: metric.value }))} />
    {!report.pagination.total ? <p className="head-report-empty">{report.reportType === 'usage' ? 'No recorded repository usage matches these filters.' : 'No records match these filters.'}</p> : <>
      <div className="head-report-details"><ReportDetailTable table={report.detailTable} />
        <fieldset className="head-report-pagination" disabled={stale || busy || Boolean(exporting)}><HeadPaginationControls pagination={report.pagination} onPage={onPage} /></fieldset>
      </div>
      {report.secondaryTables.filter(table => table.title !== 'Research domain distribution').map(table => <details className="head-report-secondary" key={table.title} open><summary>{table.title}</summary><ReportDetailTable table={table} /></details>)}
    </>}
  </section>;
}
