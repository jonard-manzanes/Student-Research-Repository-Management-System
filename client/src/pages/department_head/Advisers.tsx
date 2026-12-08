import { Eye, UserMinus } from 'lucide-react';
import { AdminTable, AdminSearch, AdminSelect, type AdminColumn } from '../../components/admin/AdminUI';
import { AdminListPagination } from '../../components/admin/AdminListControls';
import { StudentSection } from '../../components/student/StudentUI';
import { usePagination } from '../../hooks/usePagination';
import { useCallback, useEffect, useState } from "react";
import { HeadContentState, HeadPage } from "../../components/workspace/HeadUI";
import { Button, Modal } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadAdviserPhoto, getHeadDashboard, removeHeadAdviser } from "../../services/headWorkspaceService";
import { showNotification } from "../../services/notificationService";
import type { HeadAdviserWorkload, HeadDashboardData, HeadResource } from "../../types/headWorkspace";
import { HeadAdviserAccountRequests } from '../../components/workspace/HeadAdviserAccountRequests';

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]!.toUpperCase()).join("");
const formatPendingDate = (value: string | null) => value
  ? new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(value + "T00:00:00Z"))
  : "\u2014";

/** Adviser photo, or their initials when there is none or it fails to load. */
function AdviserAvatar({ adviser }: { adviser: HeadAdviserWorkload }) {
  const { token } = useAuth();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!adviser.has_photo) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    getHeadAdviserPhoto(token, adviser.id, controller.signal)
      .then(blob => { if (blob && !controller.signal.aborted) { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); } })
      .catch(() => {}); // Initials remain when the photo cannot load.
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); setUrl(null); };
  }, [token, adviser.id, adviser.has_photo]);
  const className = "head-adviser-avatar" + (adviser.online ? " head-adviser-avatar-online" : "");
  return url ? <img className={className} src={url} alt={"Profile photo of " + adviser.name} />
    : <span className={className} aria-hidden="true">{initials(adviser.name)}</span>;
}

export default function HeadAdvisers({ resource: supplied }: { resource?: HeadResource<HeadDashboardData> }) {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getHeadDashboard(token, signal), [token]);
  const resource = useHeadResource(load, supplied);
  const data = !resource.isLoading && !resource.error ? resource.data : undefined;
  const [removing, setRemoving] = useState<HeadAdviserWorkload | null>(null);
  const [selected, setSelected] = useState<HeadAdviserWorkload | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const advisers = data?.adviserWorkload ?? [];
  const [search,setSearch] = useState('');
  const [status,setStatus] = useState('');
  const [sort,setSort] = useState('name');
  const [pageSize,setPageSize] = useState(7);
  const rows = advisers.filter(item=>item.name.toLowerCase().includes(search.trim().toLowerCase()) && (!status || (status==='online' ? item.online===true : status==='offline' ? item.online===false : item.online===undefined))).sort((a,b)=>sort==='pending' ? b.pendingReviews-a.pendingReviews || a.name.localeCompare(b.name) : sort==='manuscripts' ? b.totalManuscripts-a.totalManuscripts || a.name.localeCompare(b.name) : a.name.localeCompare(b.name));
  const {pagination,setPage,pageItems} = usePagination(rows,pageSize);
  type Row = Omit<HeadAdviserWorkload,'id'> & {id:string};
  const original = (row:Row):HeadAdviserWorkload=>({...row,id:Number(row.id)});
  const columns: AdminColumn<Row>[] = [
    {key:'name',header:'Adviser',className:'admin-cell-title',render:item=><div className="head-adviser-table-name"><AdviserAvatar adviser={original(item)} /><div>{item.name}<span className="admin-subtext">{item.online===undefined ? 'Status unavailable' : item.online ? 'Online' : 'Offline'}</span></div></div>},
    {key:'assigned',header:'Assignments',render:item=><div>{item.assignedStudents} students<span className="admin-subtext">{item.totalManuscripts} manuscripts</span></div>},
    {key:'workload',header:'Review Workload',render:item=><div>{item.pendingReviews} pending<span className="admin-subtext">{item.revisionRequests} revision requests</span></div>},
    {key:'oldest',header:'Oldest Pending',render:item=>formatPendingDate(item.oldestPendingReviewAt)},
    {key:'actions',header:'Actions',className:'admin-cell-actions',render:item=><><Button variant="quiet" size="sm" className="head-table-icon-action" title="View adviser details" aria-label={'View adviser details: '+item.name} onClick={()=>setSelected(original(item))}><Eye size={17} aria-hidden="true" /></Button><Button variant="danger" size="sm" className="head-table-icon-action" title="Remove adviser" aria-label={'Remove adviser: '+item.name} disabled={busy} onClick={()=>setRemoving(original(item))}><UserMinus size={17} aria-hidden="true" /></Button></>},
  ];
  async function remove() {
    if (!removing || busy) return;
    setBusy(true); setActionError('');
    try {
      await removeHeadAdviser(token, removing.id);
      showNotification('success', removing.name + ' was removed from the department.');
      setRemoving(null); resource.onRetry?.();
    } catch (failure) { setActionError(failure instanceof Error ? failure.message : 'Unable to remove adviser.'); }
    finally { setBusy(false); }
  }

  return <HeadPage title="Advisers" description={data?.department.name}
    action={data && <HeadAdviserAccountRequests department={data.department} onChanged={resource.onRetry} />}>
      <HeadContentState resource={resource} unavailable="Adviser workload is unavailable.">
        <StudentSection title="Adviser List" className="admin-compact-list head-adviser-list">
          <form className="head-controls" role="search" onSubmit={event=>event.preventDefault()}>
            <AdminSearch id="head-adviser-search" label="Search advisers" placeholder="Adviser name" value={search} onChange={value=>{setSearch(value);setPage(1);}} />
            <AdminSelect id="head-adviser-status" label="Status" allLabel="All statuses" value={status} onChange={value=>{setStatus(value);setPage(1);}} options={[{value:'online',label:'Online'},{value:'offline',label:'Offline'},{value:'unknown',label:'Status unavailable'}]} />
            <AdminSelect id="head-adviser-sort" label="Sort by" value={sort} onChange={value=>{setSort(value);setPage(1);}} options={[{value:'name',label:'Name A-Z'},{value:'pending',label:'Most pending reviews'},{value:'manuscripts',label:'Most assigned manuscripts'}]} />
            {(search || status) && <Button variant="quiet" onClick={()=>{setSearch('');setStatus('');setPage(1);}}>Clear filters</Button>}
          </form>
          <AdminTable caption="Department advisers" columns={columns} rows={pageItems.map(item=>({...item,id:String(item.id)}))} onRowClick={item=>setSelected(original(item))} empty={search || status ? 'No advisers match your search or filters.' : 'No active advisers are assigned to this department.'} />
          <AdminListPagination id="head-advisers" noun="advisers" pagination={pagination} onPage={setPage} onPageSize={size=>{setPageSize(size);setPage(1);}} />
        </StudentSection>
      </HeadContentState>
    {selected && <Modal closeIcon title="Adviser details" open onClose={() => setSelected(null)} className="admin-modal admin-modal-wide head-adviser-requests-modal">
      <h3>{selected.name}</h3>
      <dl className="head-detail-grid">
        <div><dt>Department</dt><dd>{data?.department.name}</dd></div>
        <div><dt>Status</dt><dd>{selected.online === undefined ? 'Status unavailable' : selected.online ? 'Online' : 'Offline'}</dd></div>
        <div><dt>Assigned manuscripts</dt><dd>{selected.totalManuscripts}</dd></div>
        <div><dt>Assigned students</dt><dd>{selected.assignedStudents}</dd></div>
        <div><dt>Pending reviews</dt><dd>{selected.pendingReviews}</dd></div>
        <div><dt>Oldest pending review</dt><dd>{formatPendingDate(selected.oldestPendingReviewAt)}</dd></div>
        <div><dt>Revision requests</dt><dd>{selected.revisionRequests}</dd></div>
      </dl>
    </Modal>}
    <Modal closeIcon title="Remove adviser" open={Boolean(removing)} onClose={() => {if(!busy)setRemoving(null);}} className="admin-modal admin-confirm-modal"
      footer={<><Button disabled={busy} type="button" variant="quiet" onClick={() => setRemoving(null)}>Cancel</Button>
        <Button disabled={busy} type="button" variant="danger" onClick={remove}>Remove adviser</Button></>}>
      {actionError && <p role="alert">{actionError}</p>}
      <p>Remove <strong>{removing?.name}</strong> from {data?.department.name ?? 'your department'}?</p>
      <p className="submit-field-hint">They will no longer be able to sign in as an adviser. Reassign their students first; existing reviews and history are kept.</p>
    </Modal>
  </HeadPage>;
}
