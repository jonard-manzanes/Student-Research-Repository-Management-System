import { useCallback, useState } from 'react';
import { AdminBadge, AdminPage, AdminResultCount, AdminSearch, AdminSelect, AdminTable, type AdminColumn } from '../../components/admin/AdminUI';
import { ImportManuscriptModal } from '../../components/admin/ImportManuscriptModal';
import { RepositoryRecordModal } from '../../components/admin/RepositoryRecordModal';
import { StudentSection } from '../../components/student/StudentUI';
import { HeadPaginationControls, HeadSummary } from '../../components/workspace/HeadUI';
import { Button, ErrorState, LoadingState } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { getAdminRepository } from '../../services/historicalImportService';
import type { RepositoryAdminRecord } from '../../types/historicalImport';
import { usePagination } from '../../hooks/usePagination';
import { showNotification } from '../../services/notificationService';
import { formatAdminDate, matchesSearch } from '../../utils/adminStats';
import { repositoryAddedDate, repositoryDisplayStatus, repositoryStatusLabel, repositoryYear, repositoryQr, repositoryPublication, repositoryInWorkflow } from '../../utils/adminRepository';

const emptyFilters = { search: '', department: '', status: '', year: '', qr: '' };
type Row = Omit<RepositoryAdminRecord, 'id'> & { id: string };
const asRecord = (row: Row): RepositoryAdminRecord => ({...row,id:Number(row.id)});
export default function Repository_Management() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAdminRepository(token, signal), [token]);
  const resource = useStudentResource(load, true);
  const data = resource.data;
  const records = data?.records ?? [];
  const [filters, setFilters] = useState(emptyFilters);
  const [sort, setSort] = useState('newest');
  const [selected, setSelected] = useState<number | null>(null);
  const [editing, setEditing] = useState<RepositoryAdminRecord | 'new' | null>(null);
  const sorters: Record<string, (a: RepositoryAdminRecord,b: RepositoryAdminRecord)=>number> = {
    newest: (a,b)=>repositoryAddedDate(b).localeCompare(repositoryAddedDate(a)),
    oldest: (a,b)=>repositoryAddedDate(a).localeCompare(repositoryAddedDate(b)),
    title: (a,b)=>a.title.localeCompare(b.title),
    year: (a,b)=>repositoryYear(b).localeCompare(repositoryYear(a)) || a.title.localeCompare(b.title),
  };
  const manuscripts = records.filter(item =>
    matchesSearch(filters.search, item.title, item.authors.join(' '), item.keywords.join(' '), item.adviser_name)
    && (!filters.department || String(item.department_id) === filters.department)
    && (!filters.status || repositoryDisplayStatus(item) === filters.status)
    && (!filters.year || repositoryYear(item) === filters.year)
    && (!filters.qr || repositoryQr(item) === filters.qr)).sort(sorters[sort]);
  const { pagination, setPage, pageItems } = usePagination(manuscripts, 10);
  const setFilter = (key: keyof typeof emptyFilters, value: string) => { setFilters(current => ({ ...current, [key]: value })); setPage(1); };
  const filtered = Object.values(filters).some(Boolean);
  const years = [...new Set(records.map(repositoryYear))].sort().reverse();
  const statuses = [...new Set(records.map(repositoryDisplayStatus))].sort();
  const columns: AdminColumn<Row>[] = [
    { key:'title',header:'Research title',className:'head-manuscript-title admin-cell-title',render:item=><span className="head-title-clamp" title={item.title}>{item.title}</span> },
    { key:'authors',header:'Authors',render:item=>item.authors.join(', ') || 'Not recorded' },
    { key:'department',header:'Department',render:item=>item.department || 'Not recorded' },
    { key:'program',header:'Program',render:item=>item.program || 'Not recorded' },
    { key:'year',header:'Research year',render:item=>repositoryYear(asRecord(item)) },
    { key:'status',header:'Status',render:item=><AdminBadge status={repositoryStatusLabel(repositoryDisplayStatus(asRecord(item)))} /> },
    { key:'submitted',header:'Submitted / added',render:item=>formatAdminDate(repositoryAddedDate(asRecord(item))) },
    { key:'record',header:'Repository record',render:item=><AdminBadge status={repositoryPublication(asRecord(item))} /> },
    { key:'qr',header:'QR verification',render:item=><AdminBadge status={repositoryQr(asRecord(item))} /> },
    { key:'actions',header:'Actions',className:'head-table-action admin-cell-actions',render:item=><Button size="sm" variant="quiet" onClick={()=>setSelected(Number(item.id))} aria-label={'View details: '+item.title}>View</Button> },
  ];
  if (!data || resource.error) return <AdminPage title="Repository management" description="Manuscript records, approval progress, and repository publication status.">
    {resource.isLoading ? <LoadingState label="Loading repository records" /> : <><ErrorState title="Could not load repository" description={resource.error || 'Records unavailable.'} /><Button onClick={resource.refresh}>Try again</Button></>}
  </AdminPage>;
  return <AdminPage title="Repository management" description="Manuscript records, approval progress, and repository publication status."
    action={<Button variant="primary" onClick={()=>setEditing('new')}>Import existing manuscript</Button>}>
    <HeadSummary items={[
      {label:'Manuscript records',value:records.length,helper:`${records.filter(item=>item.source_type==='historical_import').length} imported legacy records`},
      {label:'In approval workflow',value:records.filter(repositoryInWorkflow).length,helper:'Submitted reviews, revisions and pending verification'},
      {label:'Published',value:records.filter(item=>repositoryPublication(item)==='Published').length,helper:'Records meeting repository access requirements'},
      {label:'Archived',value:records.filter(item=>repositoryPublication(item)==='Archived').length,helper:'Archived records meeting repository access requirements'},
    ]} />
    <StudentSection title="Manuscript records">
      <form className="head-controls" role="search" onSubmit={event=>event.preventDefault()}>
        <AdminSearch id="repo-search" label="Search manuscripts" placeholder="Title, author, adviser, or keyword" value={filters.search} onChange={value=>setFilter('search',value)} />
        <AdminSelect id="repo-department" label="Department" allLabel="All departments" value={filters.department} onChange={value=>setFilter('department',value)} options={data.departments.map(item=>({value:String(item.id),label:item.name}))} />
        <AdminSelect id="repo-status" label="Status" allLabel="All statuses" value={filters.status} onChange={value=>setFilter('status',value)} options={statuses.map(value=>({value,label:repositoryStatusLabel(value)}))} />
        <AdminSelect id="repo-year" label="Research year" allLabel="All years" value={filters.year} onChange={value=>setFilter('year',value)} options={years.map(value=>({value,label:value}))} />
        <AdminSelect id="repo-qr" label="QR status" allLabel="All QR statuses" value={filters.qr} onChange={value=>setFilter('qr',value)} options={['Valid','Not generated'].map(value=>({value,label:value}))} />
        <AdminSelect id="repo-sort" label="Sort by" value={sort} onChange={value=>{setSort(value);setPage(1);}} options={[{value:'newest',label:'Newest submitted / added'},{value:'oldest',label:'Oldest submitted / added'},{value:'title',label:'Title A–Z'},{value:'year',label:'Research year'}]} />
        {filtered && <Button variant="quiet" onClick={()=>{setFilters(emptyFilters);setPage(1);}}>Clear filters</Button>}
      </form>
      <AdminResultCount count={manuscripts.length} noun="manuscript" />
      <AdminTable caption="Repository manuscript records" columns={columns} rows={pageItems.map(item=>({...item,id:String(item.id)}))} empty={filtered ? 'No manuscripts match your search or filters.' : 'No manuscript records yet.'} />
      <HeadPaginationControls pagination={pagination} onPage={setPage} />
    </StudentSection>
    {selected !== null && <RepositoryRecordModal id={selected} onClose={()=>setSelected(null)} onEdit={record=>{setSelected(null);setEditing(record);}} />}
    {editing && <ImportManuscriptModal data={data} record={editing==='new' ? undefined : editing} onClose={()=>{setEditing(null);resource.refresh();}} onSaved={()=>{
      showNotification('success','Historical manuscript archived successfully.');setEditing(null);resource.refresh();
    }} />}
  </AdminPage>;
}
