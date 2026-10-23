import { useEffect, type ReactNode } from "react";
import { X } from 'lucide-react';

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "quiet" | "danger";
  size?: "sm" | "md";
};

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      className={`button button-${variant} button-${size} ${className}`}
      {...props}
    />
  );
}

export function Card({
  children,
  className = "",
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`surface-card ${className}`} {...props}>
      {children}
    </section>
  );
}

export function StatusBadge({
  status,
}: {
  status: "Draft" | "In review" | "Approved" | "Needs attention";
}) {
  const tone = status.toLowerCase().replaceAll(" ", "-");
  return <span className={`status-badge status-${tone}`}>{status}</span>;
}

type ModalProps = {
  title: ReactNode;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  closeIcon?: boolean;
};

export function Modal({ title, open, onClose, children, footer, className, closeIcon = false }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <section
        className={className ? "modal-panel " + className : "modal-panel"}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <header className="modal-header">
          <h2 id="modal-title">{title}</h2>
          <Button
            variant="quiet"
            size="sm"
            aria-label="Close dialog"
            onClick={onClose}
          >
            {closeIcon ? <X size={18} aria-hidden="true" /> : 'Close'}
          </Button>
        </header>
        <div className="modal-content">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </section>
    </div>
  );
}

export type TableColumn<T> = {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
};

export function DataTable<T extends { id: string | number }>({
  columns,
  rows,
  caption,
  mobileLabels = false,
}: {
  columns: TableColumn<T>[];
  rows: T[];
  caption: string;
  mobileLabels?: boolean;
}) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {columns.map((column) => (
                <td key={column.key} data-label={mobileLabels ? column.header : undefined}>{column.render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="state-panel">
      <span className="state-mark" aria-hidden="true">
        +
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function LoadingState({
  label = "Loading your workspace",
}: {
  label?: string;
}) {
  return (
    <div className="state-panel" role="status">
      <span className="loading-indicator" />
      <p>{label}</p>
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description,
}: {
  title?: string;
  description: string;
}) {
  return (
    <div className="state-panel error-panel" role="alert">
      <span className="state-mark" aria-hidden="true">
        !
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}
