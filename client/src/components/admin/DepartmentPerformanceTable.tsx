import { useState } from 'react';
import { Button } from '../ui';
import { AdminSearch } from './AdminUI';
import { AdminListPagination } from './AdminListControls';
import type { AnalyticsRow } from '../../types/adminAnalytics';
import { performanceRows } from '../../utils/adminAnalytics';

const columns = [ ['name','Department'],['programs','Programs'],['students','Registered students'],['advisers','Research advisers'],['submitted','Submitted'],['approved','Approved'],['pending','Pending'],['returned','Returned'],['approvalRate','Approval rate'] ] as const;
type Sort = typeof columns[number][0];
export function DepartmentPerformanceTable({rows,onDetails}: {rows:AnalyticsRow[];onDetails:(row:AnalyticsRow)=>void}) {
  const [search,setSearch] = useState(''),[sort,setSort] = useState<Sort>('name'),[direction,setDirection] = useState<'asc'|'desc'>('asc');
  const [requestedPage,setPage] = useState(1),[pageSize,setPageSize] = useState(10);
  const sorted = performanceRows(rows,search,sort,direction),total = sorted.length,totalPages=Math.ceil(total/pageSize),page=Math.min(requestedPage,Math.max(1,totalPages));
  return <>
    <div className="head-controls analytics-performance-controls">
      <AdminSearch id="department-performance-search" label="Search departments" placeholder="Department name" value={search} onChange={v=>{setSearch(v);setPage(1);}}/>
      <p className="head-result-count" role="status">{total} {total===1?'department':'departments'}</p>
      {search && <Button variant="quiet" onClick={()=>{setSearch('');setPage(1);}}>Clear search</Button>}
    </div>
    <div className="analytics-table-scroll"><table className="analytics-performance-table"><caption className="sr-only">Department research performance</caption>
      <thead><tr>{columns.map(([key,label])=><th key={key} scope="col" aria-sort={sort===key?(direction==='asc'?'ascending':'descending'):'none'}><button type="button" onClick={()=>{setSort(key);setDirection(sort===key&&direction==='asc'?'desc':'asc');setPage(1);}}>{label}{sort===key?(direction==='asc'?' ↑':' ↓'):''}</button></th>)}<th scope="col">Action</th></tr></thead>
      <tbody>{sorted.slice((page-1)*pageSize,page*pageSize).map(row=><tr key={row.id}>{columns.map(([key])=><td key={key}>{key==='approvalRate'?row.approvalRate.toFixed(1)+'%':row[key]}</td>)}<td><Button size="sm" variant="quiet" onClick={()=>onDetails(row)} aria-label={'View details for '+row.name}>View Details</Button></td></tr>)}
        {!total && <tr><td colSpan={10}>No departments match the selected filters and search.</td></tr>}
      </tbody>
    </table></div>
    <AdminListPagination id="department-performance" noun="departments" pagination={{page,pageSize,total,totalPages}} onPage={setPage} onPageSize={n=>{setPageSize(n);setPage(1);}}/>
  </>;
}
