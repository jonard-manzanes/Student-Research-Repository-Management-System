import { useState } from 'react';
import type { DepartmentAnalyticsData } from '../../types/departmentAnalytics';
import { setHeadResearchDomain } from '../../services/headWorkspaceService';
import { Button } from '../ui';
import { formatReviewTurnaround, sortAdviserWorkload } from '../../utils/departmentAnalytics';
import type { AdviserSort } from '../../utils/departmentAnalytics';

export function AdviserAnalyticsTable({ rows }: { rows: DepartmentAnalyticsData['adviserWorkload'] }) {
  const [sort, setSort] = useState<AdviserSort>('name');
  const [ascending, setAscending] = useState(true);
  function changeSort(key: typeof sort) { setSort(key); setAscending(key === sort ? !ascending : key === 'name'); }
  const ordered = sortAdviserWorkload(rows, sort, ascending);
  if (!rows.length) return <p className="head-note">No advisers are associated with this department.</p>;
  return <div className="head-table-scroll" tabIndex={0} role="region" aria-label="Adviser workload table">
    <table className="analytics-workload-table"><thead><tr>
      {([['name', 'Adviser name'], ['totalManuscripts', 'Assigned manuscripts'], ['pendingReviews', 'Pending reviews']] as const).map(([key, label]) =>
        <th key={key} scope="col" aria-sort={key === sort ? ascending ? 'ascending' : 'descending' : 'none'}><button type="button" onClick={() => changeSort(key)}>{label}{key === sort ? ascending ? ' ↑' : ' ↓' : ''}</button></th>)}
      <th scope="col">Completed reviews</th><th scope="col">Revision requests</th><th scope="col">Average turnaround</th>
    </tr></thead><tbody>{ordered.map(row => <tr key={row.id}><th scope="row">{row.name}</th><td>{row.totalManuscripts}</td><td>{row.pendingReviews}</td>
      <td>{row.completedReviews}</td><td>{row.revisionRequests}</td><td>{formatReviewTurnaround(row.averageReviewHours)}</td></tr>)}</tbody></table>
  </div>;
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
