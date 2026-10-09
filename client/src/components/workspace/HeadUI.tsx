import type { ComponentProps, ReactNode } from "react";
import { StudentEmptyState, StudentPage } from "../student/StudentUI";
import { Button, Card, ErrorState, LoadingState } from "../ui";
import type { HeadResource } from "../../types/headWorkspace";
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

export function HeadSummary({ items }: { items: { label: string; value?: number | string }[] }) {
  return <div className="head-summary-grid">{items.map(item => <Card key={item.label} className="head-summary-card">
    <p className="student-summary-label">{item.label}</p>
    <strong className={"head-summary-value" + (item.value === undefined ? " head-summary-unavailable" : "")}>{item.value ?? "Unavailable"}</strong>
  </Card>)}</div>;
}
