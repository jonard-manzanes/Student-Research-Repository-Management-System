import { useCallback, useRef, useState } from 'react';
import { AdminBadge, AdminPage, AdminResultCount, AdminSearch, AdminSelect, AdminTable, ConfirmDialog, type AdminColumn } from '../../components/admin/AdminUI';
import { StudentSection } from '../../components/student/StudentUI';
import { HeadPaginationControls, HeadSummary } from '../../components/workspace/HeadUI';
import { Button, ErrorState, LoadingState } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useStudentResource } from '../../hooks/useStudentResource';
import { usePagination } from '../../hooks/usePagination';
import { showNotification } from '../../services/notificationService';
import { getPreservation, verifyPreservation, archivePreservation, runPreservationBackup } from '../../services/digitalPreservationService';
import type { PreservationRecord, PreservationBackup } from '../../types/digitalPreservation';
import { formatAdminDate, formatAdminDateTime, formatSize, matchesSearch } from '../../utils/adminStats';

const bytes = (value:number)=>formatSize(value/1024/1024);
export default function Digital_Preservation() {
  const {token}=useAuth();
  const load=useCallback((signal:AbortSignal)=>getPreservation(token,signal),[token]);
  const resource=useStudentResource(load,true);
  const [search,setSearch]=useState(''),[integrity,setIntegrity]=useState(''),[sort,setSort]=useState('archived');
  const [backupStatus,setBackupStatus]=useState(''),[confirmBackup,setConfirmBackup]=useState(false);
  const [archiveTarget,setArchiveTarget]=useState<PreservationRecord|null>(null);
  const [busy,setBusy]=useState(false);const pending=useRef(false);
  const data=resource.data ?? {records:[],backups:[]};
  const compare:Record<string,(a:PreservationRecord,b:PreservationRecord)=>number>={
    archived:(a,b)=>(b.archived_at||'').localeCompare(a.archived_at||''),
    size:(a,b)=>(b.file_size_bytes??-1)-(a.file_size_bytes??-1),
    verified:(a,b)=>(b.checked_at||'').localeCompare(a.checked_at||''),title:(a,b)=>a.title.localeCompare(b.title),
  };
  const rows=data.records.filter(row=>matchesSearch(search,row.title,row.file_name)&&(!integrity||row.integrity_status===integrity)).sort(compare[sort]);
  const records=usePagination(rows,8);
  const backups=usePagination(data.backups.filter(row=>!backupStatus||row.status===backupStatus),6);
  const archived=new Set(data.records.filter(row=>row.manuscript_status==='archived').map(row=>row.manuscript_id)).size;
  const measured=data.records.filter(row=>row.file_size_bytes!==null);
  const verified=data.records.filter(row=>row.integrity_status==='Verified').length;
  const latest=data.backups.find(row=>row.status==='Completed');
  async function act(operation:()=>Promise<unknown>,message:string){
    if(pending.current)return;pending.current=true;setBusy(true);
    try{await operation();if(message)showNotification('success',message);setConfirmBackup(false);setArchiveTarget(null);}
    catch(error){showNotification('error',error instanceof Error?error.message:'Preservation action failed.');}
    finally{pending.current=false;setBusy(false);resource.refresh();}
  }
  const columns:AdminColumn<PreservationRecord>[]=[
    {key:'title',header:'Manuscript title',className:'head-manuscript-title admin-cell-title',render:row=><><span className="head-title-clamp">{row.title}</span><span className="admin-subtext">Version {row.version_number}</span></>},
    {key:'file',header:'File name',render:row=>row.file_name},
    {key:'size',header:'File size',render:row=>row.file_size_bytes===null?'Not measured':bytes(row.file_size_bytes)},
    {key:'archived',header:'Archive date',render:row=>formatAdminDate(row.archived_at)},
    {key:'integrity',header:'Integrity',render:row=><AdminBadge status={row.integrity_status}/>},
    {key:'checked',header:'Last checked',render:row=>formatAdminDateTime(row.checked_at)},
    {key:'actions',header:'Actions',className:'head-table-action admin-cell-actions',render:row=><>
      <Button size="sm" variant="quiet" disabled={busy} onClick={()=>act(async()=>{
        const result=await verifyPreservation(token,row.id);
        if(['Failed','Unavailable'].includes(result.status))throw new Error(result.status==='Failed'?'The PDF checksum does not match its baseline.':'The stored PDF could not be read.');
        showNotification('success',result.status==='Baseline recorded'?'Initial checksum recorded. Run Verify again to compare with this baseline.':'PDF matches its stored checksum.');
      },'')}>Verify</Button>
      {row.can_archive&&<Button size="sm" disabled={busy} onClick={()=>setArchiveTarget(row)}>Archive</Button>}
    </>},
  ];
  const backupColumns:AdminColumn<PreservationBackup>[]=[
    {key:'date',header:'Backup date',render:row=>formatAdminDateTime(row.started_at)},
    {key:'type',header:'Backup type',render:()=> 'Repository PDFs'},
    {key:'files',header:'File count',render:row=>row.file_count},
    {key:'size',header:'Backup size',render:row=>bytes(row.size_bytes)},
    {key:'status',header:'Status',render:row=><><AdminBadge status={row.status}/>{row.error_message&&<span className="admin-subtext">{row.error_message}</span>}</>},
  ];
  if(!resource.data||resource.error)return <AdminPage title="Digital preservation" description="Repository PDF integrity, archival and backup history.">
    {resource.isLoading?<LoadingState label="Loading preservation records"/>:<><ErrorState title="Could not load preservation records" description={resource.error||'Records unavailable.'}/><Button onClick={resource.refresh}>Try again</Button></>}
  </AdminPage>;
  return <AdminPage title="Digital preservation" description="Repository PDF integrity, archival and backup history."
    action={<Button variant="primary" disabled={busy} onClick={()=>setConfirmBackup(true)}>{busy?'Working…':'Back up repository PDFs'}</Button>}>
    <HeadSummary items={[
      {label:'Total archived manuscripts',value:archived,helper:'Student manuscripts marked archived'},
      {label:'Measured PDF storage',value:bytes(measured.reduce((total,row)=>total+(row.file_size_bytes||0),0)),helper:`${measured.length} of ${data.records.length} PDF sizes measured; excludes backups`},
      {label:'Integrity check status',value:`${verified} of ${data.records.length} verified`,helper:'All stored versions of eligible repository manuscripts'},
      {label:'Latest PDF backup',value:latest?formatAdminDate(latest.started_at):'None',helper:latest?`${latest.file_count} PDFs · ${bytes(latest.size_bytes)}`:undefined},
    ]}/>
    <StudentSection title="Preservation records" description="Verify reads the stored PDF and compares SHA-256 checksums. Legacy files without a checksum first record a baseline.">
      <form className="head-controls" role="search" onSubmit={event=>event.preventDefault()}>
        <AdminSearch id="pres-search" label="Search records" placeholder="Title or file name" value={search} onChange={value=>{setSearch(value);records.setPage(1);}}/>
        <AdminSelect id="pres-integrity" label="Integrity status" allLabel="All statuses" value={integrity} onChange={value=>{setIntegrity(value);records.setPage(1);}} options={['Not checked','Baseline recorded','Verified','Failed','Unavailable'].map(value=>({value,label:value}))}/>
        <AdminSelect id="pres-sort" label="Sort by" value={sort} onChange={value=>{setSort(value);records.setPage(1);}} options={[{value:'archived',label:'Archive date (newest)'},{value:'size',label:'File size (largest)'},{value:'verified',label:'Last verification'},{value:'title',label:'Title A–Z'}]}/>
      </form>
      <AdminResultCount count={rows.length} noun="record"/>
      <AdminTable caption="Preservation records" columns={columns} rows={records.pageItems} empty="No eligible repository PDF versions match your filters."/>
      <HeadPaginationControls pagination={records.pagination} onPage={records.setPage}/>
    </StudentSection>
    <StudentSection title="Backup history" description="Private PDF copies in the configured R2 bucket, with a manifest. This does not back up the database, evidence PDFs or other files."
      action={<AdminSelect id="backup-status" label="Status" allLabel="All statuses" value={backupStatus} onChange={value=>{setBackupStatus(value);backups.setPage(1);}} options={['Completed','Failed','In Progress'].map(value=>({value,label:value}))}/>}>
      <AdminTable caption="Backup history" columns={backupColumns} rows={backups.pageItems} empty="No PDF backups recorded."/>
      <HeadPaginationControls pagination={backups.pagination} onPage={backups.setPage}/>
    </StudentSection>
    <ConfirmDialog open={confirmBackup} title="Back up repository PDFs" confirmLabel={busy?'Backing up…':'Run PDF backup'} onClose={()=>{if(!busy)setConfirmBackup(false);}}
      message="Copy all versions of eligible repository PDFs to a separate private backup folder in R2 and verify the copied bytes. The database and other files are excluded."
      onConfirm={()=>act(()=>runPreservationBackup(token),'Repository PDF backup completed.')}/>
    <ConfirmDialog open={archiveTarget!==null} title="Archive manuscript" confirmLabel="Archive" onClose={()=>{if(!busy)setArchiveTarget(null);}}
      message="Mark this approved student manuscript as archived. Its current PDF must have a successful integrity check. Files and version history are retained."
      onConfirm={()=>{if(archiveTarget)void act(()=>archivePreservation(token,archiveTarget.id),'Manuscript archived.');}}/>
  </AdminPage>;
}
