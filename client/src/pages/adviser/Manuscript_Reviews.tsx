import { WorkspaceEmptyState } from "../../components/workspace/WorkspaceUI";
import { useCallback, useEffect, useState } from "react";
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
    render: (row) => <strong>{row.title}</strong>,
  },
  {
    key: "student",
    header: "Student / lead researcher",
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
      <Link className="button button-primary button-sm" to={`/adviser/reviews/${row.id}`}>
        Review
      </Link>
    ),
  },
];

export default function Manuscript_Reviews() {
  const { token } = useAuth();
  const [manuscripts, setManuscripts] = useState<AdviserManuscriptRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const loadManuscripts = useCallback(async () => {
    if (!token) {
      setError("Your session is no longer active. Please sign in again.");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError("");
    try {
      setManuscripts(await getReviewableManuscripts(token));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load reviewable manuscripts.");
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void Promise.resolve().then(loadManuscripts);
  }, [loadManuscripts]);

  return (
    <div className="role-page adviser-review-page">
      <header className="review-page-header">
        <div>
          <h1>Manuscript reviews</h1>
          <p>Manuscripts currently waiting for your adviser review.</p>
        </div>
        <span className="review-count">{manuscripts.length} waiting</span>
      </header>

      <Card className="review-list-card">
        {isLoading ? (
          <LoadingState label="Loading manuscripts assigned to you" />
        ) : error ? (
          <ErrorState title="Could not load manuscripts" description={error} />
        ) : manuscripts.length === 0 ? (
          <WorkspaceEmptyState
            title="No manuscripts awaiting review"
            description="Only manuscripts assigned to you and submitted for adviser review appear here."
            action={<Button onClick={() => void loadManuscripts()}>Refresh</Button>}
          />
        ) : (
          <DataTable
            columns={columns}
            rows={manuscripts}
            caption="Manuscripts assigned to you that are waiting for adviser review"
          />
        )}
      </Card>
    </div>
  );
}
