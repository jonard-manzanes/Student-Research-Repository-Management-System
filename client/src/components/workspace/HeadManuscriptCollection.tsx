import { Eye, ClipboardCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { Button } from '../ui';
import { StudentSection } from '../student/StudentUI';
import { AdminSearch, AdminSelect, AdminTable, type AdminColumn } from '../admin/AdminUI';
import { HeadContentState, HeadPaginationControls } from './HeadUI';
import type { HeadManuscript, HeadManuscriptList, HeadQuery, HeadResource } from '../../types/headWorkspace';
import { formatManuscriptDate, manuscriptStatusTone } from '../../utils/studentManuscript';
import { repositoryStatusLabel } from '../../utils/adminRepository';

type Row = Omit<HeadManuscript,'id'> & {id:string};
export function HeadManuscriptCollection({ resource, query, update, clear, finalReviewsOnly = false, separateSections = false, repository = false }: {
  resource: HeadResource<HeadManuscriptList>; query: HeadQuery;
  update: (key: keyof HeadQuery, value: string | number) => void; clear: () => void; finalReviewsOnly?: boolean; separateSections?: boolean; repository?: boolean;
}) {
  const navigate = useNavigate();
  const prefix = repository ? 'head-research' : finalReviewsOnly ? 'head-approvals' : 'head-manuscripts';
  const records = resource.data?.items ?? [];
  const filters = resource.data?.filters;
  const destination = (id:string) => (repository ? '/head/repository/' : '/head/manuscripts/')+id;
  const filtered = query.search || query.programId || query.year || query.academicYear || (!finalReviewsOnly && query.status !== 'all');
  const columns: AdminColumn<Row>[] = [
    {key:'title',header:'Research Title',className:'admin-cell-title',render:item=><div><span className="head-record-title">{item.title}</span><span className="admin-subtext head-record-authors">{item.members.map(member=>[member.first_name,member.last_name].filter(Boolean).join(' ')).join(', ') || '—'} · {item.research_year || item.approved_at?.slice(0,4) || '—'}</span></div>},
    {key:'unit',header:'Academic Unit',className:'head-record-unit',render:item=><div>{item.department_name || '—'}<span className="admin-subtext">{item.program_name || '—'}</span></div>},
    {key:'status',header:'Status',render:item=><span className={'status-badge status-'+manuscriptStatusTone(item.status)}>{repositoryStatusLabel(item.status)}</span>},
    {key:'date',header:repository ? 'Date Added' : 'Submitted',render:item=>formatManuscriptDate(repository ? item.approved_at || item.archived_at || item.submitted_at : item.submitted_at)},
    {key:'actions',header:'Actions',className:'admin-cell-actions',render:item=><Link className="button button-quiet button-sm head-table-icon-action" title={item.permissions.canReview && !repository ? 'Review manuscript' : 'View details'} to={destination(item.id)} aria-label={(item.permissions.canReview && !repository ? 'Review: ' : 'View details: ')+item.title}>{item.permissions.canReview && !repository ? <ClipboardCheck size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}</Link>},
  ];
  const controls = <form className="head-controls" role="search" onSubmit={event=>event.preventDefault()}>
    <AdminSearch id={prefix+'-search'} label={repository ? 'Search research' : 'Search manuscripts'} placeholder={repository ? 'Search department research' : 'Manuscript title'} value={query.search ?? ''} onChange={value=>update('search',value)} />
    {!finalReviewsOnly && <AdminSelect id={prefix+'-status'} label="Status" allLabel="All statuses" value={query.status==='all' ? '' : query.status ?? ''} onChange={value=>update('status',value || 'all')} options={(filters?.statuses ?? []).map(value=>({value,label:repositoryStatusLabel(value)}))} />}
    <AdminSelect id={prefix+'-program'} label="Program" allLabel="All programs" value={query.programId ?? ''} onChange={value=>update('programId',value)} options={(filters?.programs ?? []).map(program=>({value:String(program.id),label:program.name}))} />
    {repository && <AdminSelect id={prefix+'-year'} label="Research year" allLabel="All years" value={query.year ?? ''} onChange={value=>update('year',value)} options={(filters?.years ?? []).map(year=>({value:String(year),label:String(year)}))} />}
    {repository && <details className="head-more-filters"><summary>More Filters</summary><div className="head-controls"><AdminSelect id={prefix+'-academic-year'} label="Academic year" allLabel="All academic years" value={query.academicYear ?? ''} onChange={value=>update('academicYear',value)} options={(filters?.academicYears ?? []).map(value=>({value,label:value}))} /></div></details>}
    {filtered && <Button variant="quiet" onClick={clear}>Clear filters</Button>}
  </form>;
  const content = <HeadContentState resource={resource} unavailable="Department manuscript records are unavailable.">
    <AdminTable caption={repository ? 'Department research records' : finalReviewsOnly ? 'Manuscripts awaiting department head review' : 'Department manuscripts'} columns={columns} rows={records.map(item=>({...item,id:String(item.id)}))} onRowClick={item=>navigate(destination(item.id))} empty={filtered ? 'No manuscripts match your search or filters.' : finalReviewsOnly ? 'No manuscripts are awaiting final review.' : repository ? 'No approved research records yet.' : 'No department manuscripts are available yet.'} />
    {resource.data && <HeadPaginationControls id={prefix} noun={repository ? 'research records' : 'manuscripts'} pagination={resource.data.pagination} onPage={page=>update('page',page)} onPageSize={size=>update('pageSize',size)} />}
  </HeadContentState>;
  return separateSections ? <StudentSection title={repository ? 'Research List' : 'Manuscript List'} className="admin-compact-list">{controls}{content}</StudentSection> : <div className="admin-compact-list">{controls}{content}</div>;
}
