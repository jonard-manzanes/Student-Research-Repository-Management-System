import type { ComponentProps, ReactNode } from "react";
import { StudentEmptyState, StudentPage } from "../student/StudentUI";
import { Button, Card, ErrorState, LoadingState } from "../ui";
import type { HeadPagination, HeadResource } from "../../types/headWorkspace";
import "../../pages/department_head/head-pages.css";

export function HeadPage(props: ComponentProps<typeof StudentPage>) {
  return <div className="head-page"><StudentPage {...props} /></div>;
}

export function HeadContentState<T>({ resource, unavailable, children }: {
  resource?: HeadResource<T>;
  unavailable: string;
  children: ReactNode;
}) {
  if (resource?.isLoading) return <LoadingState label="Loading department information" />;
  if (resource?.error) return <>
    <ErrorState title="Could not load department information" description={resource.error} />
    {resource.onRetry && <Button onClick={resource.onRetry}>Try again</Button>}
  </>;
  if (resource?.data === undefined) return <StudentEmptyState title="Information unavailable">{unavailable}</StudentEmptyState>;
  return <>{children}</>;
}

export function HeadSummary({ items }: { items: { label: string; value?: number | string; helper?: string; attention?: boolean }[] }) {
  return <div className="student-summary-grid head-summary-grid">{items.map(item => <Card key={item.label} className={"head-summary-card" + (item.attention ? " staff-summary-attention" : "")}>
    <p className="student-summary-label">{item.label}</p>
    <strong className={"student-summary-value head-summary-value" + (item.value === undefined ? " head-summary-unavailable" : "")}>{item.value ?? "Unavailable"}</strong>
    {item.helper && <p className="student-summary-helper">{item.helper}</p>}
  </Card>)}</div>;
}

export function HeadPaginationControls({ pagination, onPage }: { pagination: HeadPagination; onPage: (page: number) => void }) {
  if (pagination.totalPages <= 1) return null;
  return <nav className="head-pagination" aria-label="Results pagination">
    <Button disabled={pagination.page <= 1} onClick={() => onPage(pagination.page - 1)}>Previous</Button>
    <span>Page {pagination.page} of {pagination.totalPages}</span>
    <Button disabled={pagination.page >= pagination.totalPages} onClick={() => onPage(pagination.page + 1)}>Next</Button>
  </nav>;
}

export function HeadEmptyState({ children }: { children: ReactNode }) {
  return <div className="state-panel head-empty-state"><p>{children}</p></div>;
}
