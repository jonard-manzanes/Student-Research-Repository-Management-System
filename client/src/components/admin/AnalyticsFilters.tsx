import { AdminSelect } from './AdminUI';
import { Button } from '../ui';
import { emptyAnalyticsFilters, manuscriptStatusLabels } from '../../types/adminAnalytics';
import type { AnalyticsFilters as Filters, AnalyticsOptions } from '../../types/adminAnalytics';
import { analyticsDateError } from '../../utils/adminAnalytics';
export function AnalyticsFilters({value,onChange,options,prefix,reset = false,compact = false}: {
  value:Filters;onChange:(value:Filters)=>void;options?:AnalyticsOptions;prefix:string;reset?:boolean;compact?:boolean;
}) {
  function update(key:keyof Filters,next:string) {
    onChange({...value,[key]:next,...(key==='departmentId'?{programId:''}:{}),...(key==='academicYear'?{semester:''}:{})});
  }
  const choices = (values:string[]) => values.map(v=>({value:v,label:v}));
  const semesters = value.academicYear ? [...new Set(options?.periods.filter(p=>p.academic_year===value.academicYear).map(p=>p.semester))] : options?.semesters || [];
  const additional = <>
    <AdminSelect id={prefix+'-semester'} label="Semester" value={value.semester} onChange={v=>update('semester',v)} allLabel="All semesters" options={choices(semesters)}/>
    <div className="submit-field head-field"><label htmlFor={prefix+'-from'}>Start date</label><input id={prefix+'-from'} type="date" value={value.from} onChange={e=>update('from',e.target.value)}/></div>
    <div className="submit-field head-field"><label htmlFor={prefix+'-to'}>End date (inclusive)</label><input id={prefix+'-to'} type="date" min={value.from} value={value.to} onChange={e=>update('to',e.target.value)}/></div>
  </>;
  const additionalCount = [value.semester,value.from,value.to].filter(Boolean).length;
  return <div className={'admin-analytics-filters'+(compact?' analytics-filter-toolbar':'')}>
    <AdminSelect id={prefix+'-department'} label="Department" value={value.departmentId} onChange={v=>update('departmentId',v)} allLabel="All departments" options={(options?.departments||[]).map(d=>({value:String(d.id),label:d.name}))}/>
    <AdminSelect id={prefix+'-program'} label="Program" value={value.programId} onChange={v=>update('programId',v)} allLabel="All programs" options={(options?.programs||[]).filter(p=>!value.departmentId||String(p.department_id)===value.departmentId).map(p=>({value:String(p.id),label:p.name}))}/>
    <AdminSelect id={prefix+'-academic-year'} label="Academic year" value={value.academicYear} onChange={v=>update('academicYear',v)} allLabel="All academic years" options={choices(options?.academicYears||[])}/>
    <AdminSelect id={prefix+'-status'} label="Manuscript status" value={value.status} onChange={v=>update('status',v)} allLabel="All statuses" options={Object.entries(manuscriptStatusLabels).map(([v,label])=>({value:v,label}))}/>
    {compact ? <details className="analytics-more-filters"><summary>More Filters{additionalCount ? ` (${additionalCount})` : ''}</summary><div className="analytics-additional-filters">{additional}</div></details> : additional}
    {reset && <Button variant="quiet" onClick={()=>onChange({...emptyAnalyticsFilters})}>Reset Filters</Button>}
    {analyticsDateError(value) && <p className="analytics-filter-error" role="alert">{analyticsDateError(value)}</p>}
  </div>;
}
