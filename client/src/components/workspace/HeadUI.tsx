import type { ComponentProps, ReactNode } from "react";
import { StudentEmptyState, StudentPage } from "../student/StudentUI";
import { Button, Card, ErrorState, LoadingState } from "../ui";
import type { HeadPagination, HeadResource } from "../../types/headWorkspace";
import "../../pages/department_head/head-pages.css";
import '../admin/admin-pages.css';
import '../admin/admin-modal-layout.css';
import './head-admin-pages.css';
import { AdminListPagination } from '../admin/AdminListControls';

export function HeadPage(props: ComponentProps<typeof StudentPage>) {
  return <div className="head-page admin-page head-admin-page"><StudentPage {...props} /></div>;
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

export function HeadPaginationControls({ pagination, onPage, onPageSize, noun = 'records', id = 'head' }: { pagination: HeadPagination; onPage: (page: number) => void; onPageSize?: (size: number) => void; noun?: string; id?: string }) {
  return <AdminListPagination id={id} noun={noun} pagination={pagination} onPage={onPage} onPageSize={onPageSize} />;
}

export function HeadEmptyState({ children }: { children: ReactNode }) {
  return <div className="state-panel head-empty-state"><p>{children}</p></div>;
}
