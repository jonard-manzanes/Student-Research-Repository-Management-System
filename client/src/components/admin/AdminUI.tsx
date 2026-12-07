import './admin-modal-layout.css';
import type { ReactNode } from "react";
import { StudentPage } from "../student/StudentUI";
import { Button, Modal } from "../ui";
import { adminTone } from "../../utils/adminStats";
import "../../pages/department_head/head-pages.css";
import "./admin-pages.css";

// Administrator pages reuse the compact Student/Department Head layout, tables and controls.

export function AdminPage({ title, description, action, children }: {
  title: string; description: string; action?: ReactNode; children: ReactNode;
}) {
  return <div className="head-page admin-page">
    <StudentPage title={title} description={description} action={action}>
      {children}
    </StudentPage>
  </div>;
}

export function AdminBadge({ status, label = status }: { status: string; label?: string }) {
  return <span className={"status-badge status-" + adminTone(status)}>{label}</span>;
}

export type AdminColumn<T> = { key: string; header: string; render: (row: T) => ReactNode; className?: string };

/** Desktop table that collapses into labelled cards on small screens (head-manuscript-table styles). */
export function AdminTable<T extends { id: string }>({ caption, columns, rows, empty, onRowClick }: {
  caption: string; columns: AdminColumn<T>[]; rows: T[]; empty: string;
  onRowClick?: (row: T) => void;
}) {
  if (!rows.length) return <div className="state-panel head-empty-state"><p>{empty}</p></div>;
  return <div className="head-table-scroll">
    <table className="head-manuscript-table admin-table">
      <caption className="sr-only">{caption}</caption>
      <thead><tr>{columns.map(column => <th key={column.key} scope="col" className={column.className}>{column.header}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}
        className={onRowClick ? 'admin-clickable-row' : undefined}
        tabIndex={onRowClick ? 0 : undefined}
        onClick={onRowClick ? event => {
          if ((event.target as HTMLElement).closest('button, a, input, select, textarea')) return;
          onRowClick(row);
        } : undefined}
        onKeyDown={onRowClick ? event => {
          if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return;
          event.preventDefault();
          onRowClick(row);
        } : undefined}>
        {columns.map(column => <td key={column.key} data-label={column.header} className={column.className}>
          <div className="admin-cell-content">{column.render(row)}</div>
        </td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

export function AdminSelect({ id, label, value, onChange, options, allLabel }: {
  id: string; label: string; value: string; onChange: (value: string) => void;
  options: { value: string; label: string }[]; allLabel?: string;
}) {
  return <div className="submit-field head-field">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={event => onChange(event.target.value)}>
      {allLabel && <option value="">{allLabel}</option>}
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </div>;
}

export function AdminSearch({ id, label, placeholder, value, onChange }: {
  id: string; label: string; placeholder: string; value: string; onChange: (value: string) => void;
}) {
  return <div className="submit-field head-field head-search-field">
    <label htmlFor={id}>{label}</label>
    <input id={id} type="search" placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} />
  </div>;
}

export function AdminResultCount({ count, noun }: { count: number; noun: string }) {
  return <p className="head-result-count" role="status">{count} {count === 1 ? noun : noun + "s"}</p>;
}

export function ConfirmDialog({ open, title, message, confirmLabel, danger = false, onConfirm, onClose }: {
  open: boolean; title: string; message: ReactNode; confirmLabel: string; danger?: boolean;
  onConfirm: () => void; onClose: () => void;
}) {
  return <Modal open={open} closeIcon title={title} onClose={onClose} className="admin-modal admin-confirm-modal"
    footer={<><Button onClick={onClose}>Cancel</Button><Button variant={danger ? "danger" : "primary"} onClick={onConfirm}>{confirmLabel}</Button></>}>
    <p className="admin-modal-text">{message}</p>
  </Modal>;
}

export function AdminDetailList({ items }: { items: { label: string; value: ReactNode; wide?: boolean }[] }) {
  return <dl className="head-detail-grid admin-detail-grid">
    {items.map(item => <div key={item.label} className={item.wide ? "head-detail-authors" : undefined}>
      <dt>{item.label}</dt><dd>{item.value}</dd>
    </div>)}
  </dl>;
}
