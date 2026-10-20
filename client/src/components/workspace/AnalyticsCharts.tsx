import { useState } from 'react';
import type { HeadChartRow } from '../../types/headWorkspace';

// Categorical slots in fixed order; identity is always backed by a text legend.
const seriesColors = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];

/** Vertical columns for time series; zero periods stay visible as gaps. */
export function AnalyticsColumnChart({ title, series, rows, formatLabel = label => label, formatReadout = label => label, note }: {
  title: string; series: { name: string; color: string }[]; rows: { label: string; values: number[] }[];
  formatLabel?: (label: string) => string; formatReadout?: (label: string) => string; note?: string;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  if (!rows.length || rows.every(row => row.values.every(value => !value))) return <p className="analytics-empty">No records for the selected filters.</p>;
  const maximum = Math.max(1, ...rows.flatMap(row => row.values));
  const selected = Math.min(picked ?? rows.length - 1, rows.length - 1);
  const current = rows[selected];
  const step = Math.ceil(rows.length / 12);
  const describe = (row: typeof current) => `${formatReadout(row.label)}: ${series.map((item, i) => `${row.values[i]} ${item.name.toLowerCase()}`).join(', ')}`;
  return <div className="analytics-columns">
    <div className="analytics-columns-readout" aria-live="polite">
      <span>{formatReadout(current.label)}</span>
      <div>{series.map((item, i) => <strong key={item.name}>{series.length > 1 && <i className="analytics-swatch" style={{ background: item.color }} aria-hidden="true" />}
        {current.values[i]}{series.length > 1 && <small> {item.name.toLowerCase()}</small>}</strong>)}</div>
    </div>
    <div className="analytics-columns-plot" role="group" aria-label={title} onMouseLeave={() => setPicked(null)}>
      {rows.map((row, index) => <button key={row.label} type="button" className={index === selected ? 'is-selected' : undefined} aria-pressed={index === selected} aria-label={describe(row)} title={describe(row)}
        onMouseEnter={() => setPicked(index)} onFocus={() => setPicked(index)} onClick={() => setPicked(index)}>
        {series.map((item, i) => <span key={item.name} style={{ height: `${row.values[i] / maximum * 100}%`, minHeight: row.values[i] ? 2 : 0, background: item.color }} />)}
      </button>)}
    </div>
    <div className="analytics-columns-axis" aria-hidden="true">
      {rows.map((row, index) => <span key={row.label} className={index === selected ? 'is-selected' : undefined}>{index % step === 0 || index === selected ? formatLabel(row.label) : ''}</span>)}
    </div>
    {note && <p className="analytics-empty">{note}</p>}
  </div>;
}

/** One segmented bar for parts of a whole, with a full legend. */
export function AnalyticsStackedBar({ title, rows, showZero = true }: { title: string; rows: HeadChartRow[]; showZero?: boolean }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  if (!total) return <p className="analytics-empty">No records for the selected filters.</p>;
  const colored = rows.map((row, index) => ({ ...row, color: seriesColors[index % seriesColors.length] }));
  return <div className="analytics-stacked">
    <div className="analytics-stacked-bar" aria-hidden="true">
      {colored.filter(row => row.count > 0).map(row => <span key={row.label} title={`${row.label}: ${row.count}`} style={{ flexGrow: row.count, background: row.color }} />)}
    </div>
    <ul className="analytics-legend" aria-label={title}>
      {colored.filter(row => showZero || row.count > 0).map(row => <li key={row.label}>
        <i className="analytics-swatch" style={{ background: row.color }} aria-hidden="true" />
        <span>{row.label}</span><strong>{row.count}</strong><small>{Math.round(row.count / total * 100)}%</small>
      </li>)}
    </ul>
  </div>;
}

/** Numbered top list; long manuscript titles read better than bars. */
export function AnalyticsRankedList({ title, rows, unit }: { title: string; rows: HeadChartRow[]; unit: string }) {
  const visible = rows.filter(row => row.count > 0).slice(0, 5);
  if (!visible.length) return <p className="analytics-empty">No recorded data for this metric.</p>;
  return <ol className="analytics-ranked" aria-label={title}>
    {visible.map((row, index) => <li key={row.id ?? row.label}><b>{index + 1}</b><span>{row.label}</span><small>{row.count} {unit}</small></li>)}
  </ol>;
}
