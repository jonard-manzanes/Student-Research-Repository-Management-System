import { useState } from 'react';
import type { ChartPoint } from '../../types/adminAnalytics';

/** Keyboard and touch activation mirror hover tooltips; every value also has a visible label. */
export function AnalyticsChart({title,rows,percent = false,onSelect,trend = false}: {title:string;rows:ChartPoint[];percent?:boolean;onSelect?:(index:number)=>void;trend?:boolean}) {
  const [active,setActive] = useState<number|null>(null);
  const maximum = percent ? 100 : Math.max(1,...rows.map(r=>r.count));
  const display = (n:number) => percent ? n.toFixed(1)+'%' : n.toLocaleString();
  if (!rows.length) return <p className="head-note">No matching submissions.</p>;
  const dated = rows.filter(r=>r.label!=='Not recorded');
  const x = (index:number) => 40+index/Math.max(1,dated.length-1)*440;
  const y = (count:number) => 160-count/maximum*130;
  return <>
    {trend && dated.length>0 && <svg className="analytics-trend-svg" viewBox="0 0 520 195" role="img" aria-label={title+'; exact values below'}>
      <line x1="40" x2="480" y1="160" y2="160" stroke="#ddd"/>
      <text x="30" y="164" textAnchor="end">0</text><text x="30" y="34" textAnchor="end">{maximum}</text>
      <polyline fill="none" stroke="currentColor" strokeWidth="2" points={dated.map((r,i)=>`${x(i)},${y(r.count)}`).join(' ')}/>
      {dated.map((r,i)=><circle key={r.label} tabIndex={0} className="analytics-trend-point" cx={x(i)} cy={y(r.count)} r="5" fill="currentColor" aria-label={`${r.label}: ${r.count}`}><title>{r.label}: {r.count}</title></circle>)}
      <text x="40" y="186">{dated[0].label}</text><text x="480" y="186" textAnchor="end">{dated[dated.length-1].label}</text>
    </svg>}
    <ul className="admin-analytics-chart" aria-label={title}>
    {rows.map((row,index)=><li key={row.label+'-'+index}>
      <button type="button" className="analytics-chart-row" aria-label={`${row.label}: ${display(row.count)}${onSelect?'. View details':''}`}
        onMouseEnter={()=>setActive(index)} onMouseLeave={()=>setActive(null)} onFocus={()=>setActive(index)} onBlur={()=>setActive(null)}
        onClick={()=>{setActive(index);onSelect?.(index);}} aria-describedby={active===index?title.replaceAll(' ','-')+'-tooltip':undefined}>
        <span className="analytics-chart-label"><span>{row.label}</span><strong>{display(row.count)}</strong></span>
        {!trend && <span className="analytics-chart-track" aria-hidden="true"><span style={{width:(row.count/maximum*100)+'%'}}/></span>}
        {active===index && <span role="tooltip" id={title.replaceAll(' ','-')+'-tooltip'} className="analytics-tooltip">{row.label}: {display(row.count)}</span>}
      </button>
    </li>)}
  </ul></>;
}
