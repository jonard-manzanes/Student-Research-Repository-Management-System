import { WorkspaceEmptyState } from "../../components/workspace/WorkspaceUI";
import { useCallback, useEffect } from "react";
import { Link } from "react-router";
import { useAuth } from "../../hooks/useAuth";
import {
  Card,
  DataTable,
  ErrorState,
  LoadingState,
  StatusBadge,
  Button,
  type TableColumn,
} from "../../components/ui";
import {
  getReviewableManuscripts,
} from "../../services/adviserReviewService";
import { useStudentResource } from "../../hooks/useStudentResource";
import type { AdviserManuscriptRow } from "../../types/adviserReview";

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(date);
}

const columns: TableColumn<AdviserManuscriptRow>[] = [
  {
    key: "title",
    header: "Research title",
    render: (row) => <Link className="adviser-review-row-link" to={`/adviser/reviews/${row.id}`}>{row.title}</Link>,
  },
  {
    key: "student",
    header: "Author",
    render: (row) => row.student_name,
  },
  {
    key: "program",
    header: "Program / department",
    render: (row) => (
      <span>
        {row.program_name || "—"}
        <small className="review-table-subtitle">{row.department_name || "Department not set"}</small>
      </span>
    ),
  },
  {
    key: "version",
    header: "Version",
    render: (row) => `v${row.current_version}`,
  },
  {
    key: "submitted",
    header: "Submitted",
    render: (row) => formatDate(row.submitted_at),
  },
  {
    key: "status",
    header: "Status",
    render: () => <StatusBadge status="In review" />,
  },
  {
    key: "action",
    header: "Action",
    render: (row) => (
      <Link className="button button-primary button-sm adviser-review-row-action" to={`/adviser/reviews/${row.id}`}>
        Review
      </Link>
    ),
  },
];

export default function Manuscript_Reviews() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getReviewableManuscripts(token ?? "", signal), [token]);
  const { data, error, isLoading, refresh } = useStudentResource(load, true);
  const manuscripts = data ?? [];

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 60000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  return (
    <div className="role-page adviser-review-page">
      <div className="result-count-group">
<header className="review-page-header">
        <div>
          <h1>Manuscript reviews</h1>
          <p>Manuscripts currently waiting for your adviser review.</p>
        </div>
        {!error && manuscripts.length > 0 && <span className="review-count">{manuscripts.length} waiting</span>}
      </header>

      <Card className="review-list-card">
        {isLoading && !data ? (
          <LoadingState label="Loading manuscripts assigned to you" />
        ) : error ? (
          <><ErrorState title="Could not load manuscripts" description={error} /><Button onClick={refresh}>Try again</Button></>
        ) : manuscripts.length === 0 ? (
          <WorkspaceEmptyState
            title="No manuscripts awaiting review"
            description="Assigned manuscripts will appear here when submitted for adviser review."
          />
        ) : (
          <DataTable
            mobileLabels
            columns={columns}
            rows={manuscripts}
            caption="Manuscripts assigned to you that are waiting for adviser review"
          />
        )}
      </Card>
</div>
    </div>
  );
}
