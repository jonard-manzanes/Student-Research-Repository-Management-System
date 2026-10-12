import type { HeadChartRow } from "../../types/headWorkspace";

export function HeadAnalyticsChart({ title, rows, trend = false, total, unit = 'Manuscript', showScale = true, rowTone }: {
  title: string; rows: HeadChartRow[]; trend?: boolean; total?: number; unit?: string; showScale?: boolean;
  rowTone?: (row: HeadChartRow) => 'success' | 'danger' | 'warning' | 'neutral';
}) {
  if (!rows.length) return <p className="head-note">No recorded data for this metric.</p>;
  const chronological = trend && rows.length > 1 && rows.every(row => /^\d{4}-\d{2}$/.test(row.label));
  const ordered = chronological ? [...rows].sort((a, b) => a.label.localeCompare(b.label)) : rows;
  const maximum = Math.max(1, ...rows.map(row => row.count), total ?? 0);
  const step = Math.max(1, Math.ceil(maximum / 4));
  const ceiling = step * (Math.floor(maximum / step) + 1);
  const monthIndex = (label: string) => Number(label.slice(0, 4)) * 12 + Number(label.slice(5, 7));
  const start = monthIndex(ordered[0].label);
  const end = monthIndex(ordered[ordered.length - 1].label);
  const x = (label: string) => 40 + (monthIndex(label) - start) / (end - start) * 420;
  const y = (count: number) => 150 - count / ceiling * 130;
  return <>
    {chronological && <svg className="head-trend-chart" viewBox="0 0 500 180" role="img" aria-label={title + "; monthly " + unit.toLowerCase() + " counts listed below"}>
      {[0, ceiling].map(value => <g key={value}>
        <line x1="40" x2="460" y1={y(value)} y2={y(value)} className="head-trend-grid" />
        <text x="32" y={y(value) + 4} textAnchor="end">{value}</text>
      </g>)}
      <polyline points={ordered.map(row => `${x(row.label)},${y(row.count)}`).join(" ")} className="head-trend-line" />
      {ordered.map(row => <circle key={row.label} cx={x(row.label)} cy={y(row.count)} r="3" className="head-trend-point"><title>{row.label + ": " + row.count}</title></circle>)}
      <text x="40" y="172">{ordered[0].label}</text>
      <text x="460" y="172" textAnchor="end">{ordered[ordered.length - 1].label}</text>
    </svg>}
    {showScale && <p className="head-chart-scale">{chronological ? `Monthly ${unit.toLowerCase()} counts · ` : `${unit} counts · scale `}0–{ceiling}</p>}
    <ul className={"head-chart" + (chronological ? " head-trend-values" : "")} aria-label={title}>
      {ordered.map(row => <li key={row.id ?? row.label} className={rowTone ? `analytics-status-${rowTone(row)}` : undefined}>
        <div className="head-chart-label"><span>{row.label}</span><strong>{row.count}</strong></div>
        {!chronological && <div className="head-chart-track" aria-hidden="true"><span style={{ width: (row.count / ceiling * 100) + "%" }} /></div>}
      </li>)}
    </ul>
  </>;
}
