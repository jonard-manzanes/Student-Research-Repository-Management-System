import type { HeadPagination } from '../../types/headWorkspace';
import { AdminSelect } from './AdminUI';
import { Button } from '../ui';
import './admin-list-controls.css';

export function AdminSummaryFilters({ items, value, onChange }: {
  items: { value: string; label: string; count: number }[];
  value: string; onChange: (value: string) => void;
}) {
  return <div className="admin-summary-filters" aria-label="Filter by summary category">
    {items.map(item => <button type="button" key={item.value} aria-pressed={value === item.value} onClick={() => onChange(item.value)}>
      <span>{item.label}</span><strong>{item.count}</strong>
    </button>)}
  </div>;
}

export function AdminListPagination({ id, pagination, noun, onPage, onPageSize, showNavigation = true, pageSizes = [5, 7, 10, 25, 50] }: {
  id: string; pagination: HeadPagination; noun: string;
  onPage: (page: number) => void; onPageSize?: (size: number) => void;
  showNavigation?: boolean; pageSizes?: number[];
}) {
  const { page, pageSize, total, totalPages } = pagination;
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])].filter(value => value > 0 && value <= totalPages).sort((a, b) => a - b);
  return <div className="admin-list-pagination">
    <p role="status">Showing {total ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, total)} of {total} {noun}</p>
    {onPageSize && <AdminSelect id={id + '-page-size'} label="Rows per page" value={String(pageSize)} onChange={value => onPageSize(Number(value))}
      options={pageSizes.map(size => ({ value: String(size), label: String(size) }))} />}
    {showNavigation && totalPages > 1 && <nav aria-label={noun + ' pagination'}>
      <Button disabled={page === 1} onClick={() => onPage(page - 1)}>Previous</Button>
      {pages.map((value, index) => <span key={value}>
        {index > 0 && value - pages[index - 1] > 1 && <span className="admin-page-gap">…</span>}
        <Button aria-label={'Page ' + value} aria-current={page === value ? 'page' : undefined} variant={page === value ? 'primary' : 'quiet'} onClick={() => onPage(value)}>{value}</Button>
      </span>)}
      <Button disabled={page === totalPages} onClick={() => onPage(page + 1)}>Next</Button>
    </nav>}
  </div>;
}
