import { useCallback, useState } from 'react';
import { AdminBadge, AdminPage, AdminSearch, AdminSelect, AdminTable, type AdminColumn } from '../../components/admin/AdminUI';
import { StudentSection } from '../../components/student/StudentUI';
import { AdminListPagination, AdminSummaryFilters } from '../../components/admin/AdminListControls';
import { Button, ErrorState, LoadingState } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { usePagination } from '../../hooks/usePagination';
import { getAdminRepository } from '../../services/historicalImportService';
import type { RepositoryAdminRecord } from '../../types/historicalImport';
import { formatAdminDate, matchesSearch } from '../../utils/adminStats';
import { adminQrDate, adminQrIdentifier, adminQrStatus, qrCandidate } from '../../utils/adminQr';
import { AdminVerificationDialog } from '../../components/admin/AdminQrCode';
import { RepositoryRecordModal } from '../../components/admin/RepositoryRecordModal';
import { ImportManuscriptModal } from '../../components/admin/ImportManuscriptModal';

type QrRow = Omit<RepositoryAdminRecord, 'id'> & { id: string; qrStatus: string; qrId: string | null; qrDate: string | null };
export default function QR_Verification() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAdminRepository(token, signal), [token]);
  const resource = useStudentResource(load);
  const [pageSize, setPageSize] = useState(7);
  const [sort, setSort] = useState('newest');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [department, setDepartment] = useState('');
  const [source, setSource] = useState('');
  const [selected, setSelected] = useState<QrRow | null>(null);
  const [editing, setEditing] = useState<RepositoryAdminRecord | null>(null);
  const approved: QrRow[] = (resource.data?.records ?? []).filter(qrCandidate).map(record=>({
    ...record,id:String(record.id),qrStatus:adminQrStatus(record),qrId:adminQrIdentifier(record),qrDate:adminQrDate(record),
  }));
  const rows = approved.filter(item=>matchesSearch(search,item.title,item.qrId) && (!status || item.qrStatus===status) && (!department || String(item.department_id)===department) && (!source || item.source_type===source))
    .sort((a,b)=>sort==='title' ? a.title.localeCompare(b.title) : sort==='oldest' ? (a.qrDate || a.created_at || '').localeCompare(b.qrDate || b.created_at || '') : (b.qrDate || b.created_at || '').localeCompare(a.qrDate || a.created_at || ''));
  const { pagination, setPage, pageItems } = usePagination(rows, pageSize);
  const count = (value: string) => approved.filter(item=>item.qrStatus===value).length;
  const columns: AdminColumn<QrRow>[] = [
    {key:'title',header:'Research Title',className:'admin-cell-title',render:item=><div>{item.title}<span className="admin-subtext">{item.authors.join(', ') || '—'}</span><span className="admin-subtext">{item.source_type==='historical_import' ? 'Historical import' : 'Student submission'} · {item.qrId || '—'}</span></div>},
    {key:'academic',header:'Academic Unit',render:item=><div>{item.department || '—'}<span className="admin-subtext">{item.program || '—'}</span></div>},
    {key:'status',header:'QR Status',render:item=><AdminBadge status={item.qrStatus}/>},
    {key:'approved',header:'Approved / Archived',render:item=>item.qrDate ? formatAdminDate(item.qrDate) : '—'},
    {key:'verify',header:'Actions',className:'head-table-action admin-cell-actions',render:item=><Button variant="quiet" size="sm" aria-label={'View details for '+item.title} onClick={()=>setSelected(item)}>{item.qrStatus==='Valid' && item.qrId ? 'View verification' : 'View'}</Button>},
  ];
  if (resource.isLoading || resource.error || !resource.data) return <AdminPage title="QR verification management" description="QR records for stored manuscript versions and archived historical imports.">
    {resource.isLoading ? <LoadingState label="Loading QR records"/> : <><ErrorState title="Could not load QR records" description={resource.error || 'QR records unavailable.'}/><Button onClick={resource.refresh}>Try again</Button></>}
  </AdminPage>;
  return <AdminPage title="QR verification management" description="QR records for stored manuscript versions and archived historical imports.">
    <AdminSummaryFilters value={status} onChange={value=>{setStatus(value);setPage(1);}} items={[
      {value:'',label:'Total QR Records',count:approved.length},
      ...['Valid','Not issued','Not eligible'].map(value=>({value,label:value,count:count(value)})),
    ]} />
    <StudentSection title="QR Record List" className="admin-compact-list">
      <form className="head-controls" role="search" onSubmit={event=>event.preventDefault()}>
        <AdminSearch id="qr-search" label="Search QR records" placeholder="Title or identifier" value={search} onChange={value=>{setSearch(value);setPage(1);}}/>
        <AdminSelect id="qr-status" label="QR status" allLabel="All statuses" value={status} onChange={value=>{setStatus(value);setPage(1);}} options={['Valid','Not issued','Not eligible'].map(value=>({value,label:value}))}/>
        <AdminSelect id="qr-department" label="Department" allLabel="All departments" value={department} onChange={value=>{setDepartment(value);setPage(1);}} options={resource.data.departments.map(item=>({value:String(item.id),label:item.name}))}/>
        <details className="admin-more-filters"><summary>More Filters{source ? ' (1)' : ''}</summary><div><AdminSelect id="qr-source" label="Record type" allLabel="All types" value={source} onChange={value=>{setSource(value);setPage(1);}} options={[{value:'historical_import',label:'Historical import'},{value:'student_submission',label:'Student submission'}]}/></div></details>
        <AdminSelect id="qr-sort" label="Sort by" value={sort} onChange={value=>{setSort(value);setPage(1);}} options={[{value:'newest',label:'Newest first'},{value:'oldest',label:'Oldest first'},{value:'title',label:'Title A-Z'}]}/>
        {(search || status || department || source) && <Button variant="quiet" onClick={()=>{setSearch('');setStatus('');setDepartment('');setSource('');setPage(1);}}>Clear filters</Button>}
      </form>
      <AdminTable caption="QR verification records" columns={columns} rows={pageItems} onRowClick={setSelected} empty={search || status || department || source ? 'No QR records match your search or filters.' : 'No approved or archived records yet.'}/>
      <AdminListPagination id="qr" noun="QR records" pagination={pagination} onPage={setPage} onPageSize={size=>{setPageSize(size);setPage(1);}} />
    </StudentSection>
    {selected && (selected.qrStatus==='Valid' && selected.qrId
      ? <AdminVerificationDialog token={token} id={Number(selected.id)} identifier={selected.qrId} onClose={()=>setSelected(null)} />
      : <RepositoryRecordModal id={Number(selected.id)} onClose={()=>setSelected(null)} onEdit={record=>{setSelected(null);setEditing(record);}} />)}
    {editing && <ImportManuscriptModal data={resource.data} record={editing} onClose={()=>{setEditing(null);resource.refresh();}} onSaved={()=>{setEditing(null);resource.refresh();}} />}
  </AdminPage>;
}
