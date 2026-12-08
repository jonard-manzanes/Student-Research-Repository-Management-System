import { AdminSelect, AdminTable } from '../admin/AdminUI';
import { useState } from 'react';
import type { DepartmentAnalyticsData } from '../../types/departmentAnalytics';
import { setHeadResearchDomain } from '../../services/headWorkspaceService';
import { Button } from '../ui';
import { formatReviewTurnaround, sortAdviserWorkload } from '../../utils/departmentAnalytics';
import type { AdviserSort } from '../../utils/departmentAnalytics';

export function AdviserAnalyticsTable({ rows }: { rows: DepartmentAnalyticsData['adviserWorkload'] }) {
  const [sort, setSort] = useState<AdviserSort>('name');
  const [ascending, setAscending] = useState(true);
  const ordered = sortAdviserWorkload(rows, sort, ascending);
  return <>
    <div className="head-controls">
      <AdminSelect id="analytics-workload-sort" label="Sort by" value={sort} onChange={value=>setSort(value as AdviserSort)} options={[{value:'name',label:'Adviser name'},{value:'totalManuscripts',label:'Assigned manuscripts'},{value:'pendingReviews',label:'Pending reviews'}]} />
      <AdminSelect id="analytics-workload-order" label="Order" value={ascending ? 'asc' : 'desc'} onChange={value=>setAscending(value === 'asc')} options={[{value:'asc',label:'Ascending'},{value:'desc',label:'Descending'}]} />
    </div>
    <AdminTable caption="Adviser workload" rows={ordered.map(row=>({...row,id:String(row.id)}))} empty="No advisers are associated with this department." columns={[
      {key:'name',header:'Adviser',className:'admin-cell-title',render:row=><strong>{row.name}</strong>},
      {key:'assigned',header:'Assigned Manuscripts',render:row=>row.totalManuscripts},
      {key:'pending',header:'Pending Reviews',render:row=>row.pendingReviews},
      {key:'completed',header:'Completed Reviews',render:row=>row.completedReviews},
      {key:'revision',header:'Revision Requests',render:row=>row.revisionRequests},
      {key:'turnaround',header:'Average Turnaround',render:row=>formatReviewTurnaround(row.averageReviewHours)},
    ]} />
  </>;
}

export function ResearchDomainEditor({ token, records, onSaved }: { token: string | null; records: DepartmentAnalyticsData['unclassified']; onSaved: () => void }) {
  const [id, setId] = useState('');
  const [domain, setDomain] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  if (!records.length) return null;
  return <details className="analytics-domain-editor"><summary>Record a research domain</summary>
    <p className="head-note">Use verified research metadata. Existing titles and keywords are never used to infer domains. Showing up to 50 unclassified manuscripts in this scope.</p>
    <form onSubmit={async event => {
      event.preventDefault(); setSaving(true); setMessage('');
      try { await setHeadResearchDomain(token, Number(id), domain.trim()); setId(''); setDomain(''); setMessage('Research domain saved.'); onSaved(); }
      catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to save research domain.'); }
      finally { setSaving(false); }
    }}>
      <div className="submit-field"><label htmlFor="analytics-domain-manuscript">Manuscript</label><select id="analytics-domain-manuscript" required value={id} disabled={saving} onChange={event => setId(event.target.value)}>
        <option value="">Select manuscript</option>{records.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
      </select></div>
      <div className="submit-field"><label htmlFor="analytics-domain">Recorded domain</label><input id="analytics-domain" required maxLength={150} value={domain} disabled={saving} onChange={event => setDomain(event.target.value)} /></div>
      <Button type="submit" disabled={saving || !id || !domain.trim()}>{saving ? 'Saving…' : 'Save domain'}</Button>
      {message && <p className="head-note" role="status">{message}</p>}
    </form>
  </details>;
}
