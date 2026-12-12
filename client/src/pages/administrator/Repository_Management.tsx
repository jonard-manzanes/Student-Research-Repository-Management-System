import { FileUp } from 'lucide-react';
import { useCallback, useState } from 'react';
import { AdminPage, AdminSearch, AdminSelect, AdminTable, type AdminColumn } from '../../components/admin/AdminUI';
import { ImportManuscriptModal } from '../../components/admin/ImportManuscriptModal';
import { RepositoryRecordModal } from '../../components/admin/RepositoryRecordModal';
import { StudentSection } from '../../components/student/StudentUI';
import './repository-management.css';
import { AdminListPagination } from '../../components/admin/AdminListControls';
import { Button, ErrorState, LoadingState } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { getAdminRepository } from '../../services/historicalImportService';
import type { RepositoryAdminRecord } from '../../types/historicalImport';
import { usePagination } from '../../hooks/usePagination';
import { showNotification } from '../../services/notificationService';
import { formatAdminDate, matchesSearch } from '../../utils/adminStats';
import { repositoryAddedDate, repositoryDisplayStatus, repositoryStatusLabel, repositoryYear, repositoryQr, repositoryStatusTone, repositoryInWorkflow } from '../../utils/adminRepository';

const emptyFilters = { search: '', department: '', status: '', year: '', qr: '' };
type Row = Omit<RepositoryAdminRecord, 'id'> & { id: string };
const asRecord = (row: Row): RepositoryAdminRecord => ({...row,id:Number(row.id)});
export default function Repository_Management({
  mode = "admin",
}: {
  mode?: "admin" | "digital" | "import";
} = {}) {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAdminRepository(token, signal), [token]);
  const resource = useStudentResource(load, true);
  const data = resource.data;
  const records = data?.records ?? [];
  const [filters, setFilters] = useState(emptyFilters);
  const [category, setCategory] = useState('all');
  const [pageSize, setPageSize] = useState(7);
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
    (category === 'all' || (category === 'progress' ? repositoryInWorkflow(item) : repositoryDisplayStatus(item) === category))
    && matchesSearch(filters.search, item.title, item.authors.join(' '), item.keywords.join(' '), item.adviser_name)
    && (!filters.department || String(item.department_id) === filters.department)
    && (!filters.status || repositoryDisplayStatus(item) === filters.status)
    && (!filters.year || repositoryYear(item) === filters.year)
    && (!filters.qr || repositoryQr(item) === filters.qr)).sort(sorters[sort]);
  const { pagination, setPage, pageItems } = usePagination(manuscripts, pageSize);
  const setFilter = (key: keyof typeof emptyFilters, value: string) => { setFilters(current => ({ ...current, [key]: value })); setPage(1); };
  const filtered = Object.values(filters).some(Boolean) || category !== 'all';
  const years = [...new Set(records.map(repositoryYear))].sort().reverse();
  const statuses = [...new Set(records.map(repositoryDisplayStatus))].sort();
  const columns: AdminColumn<Row>[] = [
    { key:'title',header:'Research Title',className:'admin-cell-title',render:item=><div><span className="repo-title">{item.title}</span><span className="admin-subtext">{item.authors.join(', ') || '—'} · {repositoryYear(asRecord(item)).replace('Not recorded','—')}</span></div> },
    { key:'academic',header:'Academic Unit',render:item=><div>{item.department || '—'}<span className="admin-subtext">{item.program || '—'}</span></div> },
    { key:'status',header:'Status',render:item=>{const status=repositoryDisplayStatus(asRecord(item));return <span className={'status-badge status-'+repositoryStatusTone(status)}>{repositoryStatusLabel(status)}</span>;} },
    { key:'added',header:'Date Added',render:item=>repositoryAddedDate(asRecord(item)) ? formatAdminDate(repositoryAddedDate(asRecord(item))) : '—' },
    { key:'actions',header:'Actions',className:'admin-cell-actions',render:item=><Button size="sm" variant="quiet" onClick={()=>setSelected(Number(item.id))} aria-label={'View details: '+item.title}>View</Button> },
  ];
  if (!data || resource.error) return <AdminPage title={mode === "import" ? "Import past repository" : mode === "digital" ? "Digital repository" : "Repository management"} description="Manuscript records, approval progress, and repository publication status.">
    {resource.isLoading ? <LoadingState label="Loading repository records" /> : <><ErrorState title="Could not load repository" description={resource.error || 'Records unavailable.'} /><Button onClick={resource.refresh}>Try again</Button></>}
  </AdminPage>;
  return <AdminPage title={mode === "import" ? "Import past repository" : mode === "digital" ? "Digital repository" : "Repository management"} description="Manuscript records, approval progress, and repository publication status."
    action={mode !== "digital" ? <Button variant="primary" onClick={()=>setEditing('new')}><FileUp size={16} aria-hidden="true" />Import Past Repository</Button> : undefined}>
    <div className="repo-summary" aria-label="Filter manuscripts by category">
      {[
        {key:'all',label:'Total Manuscripts',count:records.length},
        {key:'progress',label:'In Progress',count:records.filter(repositoryInWorkflow).length},
        {key:'published',label:'Published',count:records.filter(item=>repositoryDisplayStatus(item)==='published').length},
        {key:'archived',label:'Archived',count:records.filter(item=>repositoryDisplayStatus(item)==='archived').length},
      ].map(item=><button type="button" key={item.key} className="repo-summary-card" aria-pressed={category===item.key} onClick={()=>{setCategory(item.key);setFilter('status','');}}><span>{item.label}</span><strong>{item.count}</strong></button>)}
    </div>
    <div className="repo-management-list"><StudentSection title="Manuscript List">
      <form className="head-controls" role="search" onSubmit={event=>event.preventDefault()}>
        <AdminSearch id="repo-search" label="Search manuscripts" placeholder="Title, author, adviser, or keyword" value={filters.search} onChange={value=>setFilter('search',value)} />
        <AdminSelect id="repo-department" label="Department" allLabel="All departments" value={filters.department} onChange={value=>setFilter('department',value)} options={data.departments.map(item=>({value:String(item.id),label:item.name}))} />
        <AdminSelect id="repo-status" label="Status" allLabel="All statuses" value={filters.status} onChange={value=>{setCategory('all');setFilter('status',value);}} options={statuses.map(value=>({value,label:repositoryStatusLabel(value)}))} />
        <AdminSelect id="repo-year" label="Research year" allLabel="All years" value={filters.year} onChange={value=>setFilter('year',value)} options={years.map(value=>({value,label:value.replace('Not recorded','—')}))} />
        <details className="repo-more-filters"><summary>More Filters{filters.qr ? " (1)" : ""}</summary><div><AdminSelect id="repo-qr" label="QR status" allLabel="All QR statuses" value={filters.qr} onChange={value=>setFilter('qr',value)} options={['Valid','Not generated'].map(value=>({value,label:value}))} /></div></details>
        <AdminSelect id="repo-sort" label="Sort by" value={sort} onChange={value=>{setSort(value);setPage(1);}} options={[{value:'newest',label:'Newest added'},{value:'oldest',label:'Oldest added'},{value:'title',label:'Title A–Z'},{value:'year',label:'Research year'}]} />
        {filtered && <Button variant="quiet" onClick={()=>{setFilters(emptyFilters);setCategory('all');setPage(1);}}>Clear filters</Button>}
      </form>

      <AdminTable caption="Repository manuscript records" columns={columns} rows={pageItems.map(item=>({...item,id:String(item.id)}))} onRowClick={item=>setSelected(Number(item.id))} empty={filtered ? 'No manuscripts match your search or filters.' : 'No manuscript records yet.'} />
      <AdminListPagination id="repo" noun="manuscripts" pagination={pagination} onPage={setPage} onPageSize={size=>{setPageSize(size);setPage(1);}} />
    </StudentSection></div>
    {selected !== null && <RepositoryRecordModal id={selected} onClose={()=>setSelected(null)} onEdit={record=>{setSelected(null);setEditing(record);}} />}
    {editing && <ImportManuscriptModal data={data} record={editing==='new' ? undefined : editing} onClose={()=>{setEditing(null);resource.refresh();}} onSaved={()=>{
      showNotification('success','Historical manuscript archived successfully.');setEditing(null);resource.refresh();
    }} />}
  </AdminPage>;
}
