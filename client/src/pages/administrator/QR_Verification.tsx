import { useCallback, useState } from 'react';
import { AdminBadge, AdminPage, AdminResultCount, AdminSearch, AdminSelect, AdminTable, type AdminColumn } from '../../components/admin/AdminUI';
import { StudentSection } from '../../components/student/StudentUI';
import { HeadPaginationControls, HeadSummary } from '../../components/workspace/HeadUI';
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
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<QrRow | null>(null);
  const [editing, setEditing] = useState<RepositoryAdminRecord | null>(null);
  const approved: QrRow[] = (resource.data?.records ?? []).filter(qrCandidate).map(record=>({
    ...record,id:String(record.id),qrStatus:adminQrStatus(record),qrId:adminQrIdentifier(record),qrDate:adminQrDate(record),
  }));
  const rows = approved.filter(item=>matchesSearch(search,item.title,item.qrId) && (!status || item.qrStatus===status))
    .sort((a,b)=>(b.qrDate || b.created_at || '').localeCompare(a.qrDate || a.created_at || ''));
  const { pagination, setPage, pageItems } = usePagination(rows,10);
  const count = (value: string) => approved.filter(item=>item.qrStatus===value).length;
  const columns: AdminColumn<QrRow>[] = [
    {key:'title',header:'Research title',className:'head-manuscript-title admin-cell-title',render:item=><span className="head-title-clamp" title={item.title}>{item.title}</span>},
    {key:'program',header:'Program',render:item=>item.program || 'Not recorded'},
    {key:'approved',header:'Approved / archived',className:'admin-cell-nowrap',render:item=>formatAdminDate(item.qrDate)},
    {key:'source',header:'Record type',render:item=>item.source_type==='historical_import' ? 'Historical import' : 'Student submission'},
    {key:'id',header:'QR identifier',render:item=>item.qrId ? <span className="admin-mono">{item.qrId}</span> : <span className="admin-cell-muted">Not issued</span>},
    {key:'status',header:'QR status',render:item=><AdminBadge status={item.qrStatus}/>},
    {key:'verify',header:'Verification',render:item=>item.qrStatus==='Valid' && item.qrId ? <Button variant="quiet" size="sm" aria-label={`View verification for ${item.title}`} onClick={()=>setSelected(item)}>View verification</Button> : 'Unavailable'},
  ];
  if (resource.isLoading || resource.error || !resource.data) return <AdminPage title="QR verification management" description="QR records for stored manuscript versions and archived historical imports.">
    {resource.isLoading ? <LoadingState label="Loading QR records"/> : <><ErrorState title="Could not load QR records" description={resource.error || 'QR records unavailable.'}/><Button onClick={resource.refresh}>Try again</Button></>}
  </AdminPage>;
  return <AdminPage title="QR verification management" description="QR records for stored manuscript versions and archived historical imports.">
    <HeadSummary items={[
      {label:'Approved / archived records',value:approved.length,helper:'Approved or archived manuscripts and historical archives'},
      {label:'Valid QR records',value:count('Valid'),helper:'Issued QR for an eligible repository record'},
      {label:'Not issued',value:count('Not issued'),helper:'Eligible records without a stored QR'},
      {label:'Not eligible',value:count('Not eligible'),helper:'Approval or publication requirements are incomplete'},
    ]}/>
    <StudentSection title="QR records">
      <form className="head-controls" role="search" onSubmit={event=>event.preventDefault()}>
        <AdminSearch id="qr-search" label="Search QR records" placeholder="Title or identifier" value={search} onChange={value=>{setSearch(value);setPage(1);}}/>
        <AdminSelect id="qr-status" label="QR status" allLabel="All statuses" value={status} onChange={value=>{setStatus(value);setPage(1);}} options={['Valid','Not issued','Not eligible'].map(value=>({value,label:value}))}/>
        {(search || status) && <Button variant="quiet" onClick={()=>{setSearch('');setStatus('');setPage(1);}}>Clear filters</Button>}
      </form>
      <AdminResultCount count={rows.length} noun="record"/>
      <AdminTable caption="QR verification records" columns={columns} rows={pageItems} onRowClick={setSelected} empty={search || status ? 'No QR records match your search or filters.' : 'No approved or archived records yet.'}/>
      <HeadPaginationControls pagination={pagination} onPage={setPage}/>
      <p className="head-note">View verification shows the verification details and QR code together. Student QR codes are issued during final approval; historical QR codes are issued automatically when the import is archived.</p>
    </StudentSection>
    {selected && (selected.qrStatus==='Valid' && selected.qrId
      ? <AdminVerificationDialog token={token} id={Number(selected.id)} identifier={selected.qrId} onClose={()=>setSelected(null)} />
      : <RepositoryRecordModal id={Number(selected.id)} onClose={()=>setSelected(null)} onEdit={record=>{setSelected(null);setEditing(record);}} />)}
    {editing && <ImportManuscriptModal data={resource.data} record={editing} onClose={()=>{setEditing(null);resource.refresh();}} onSaved={()=>{setEditing(null);resource.refresh();}} />}
  </AdminPage>;
}
