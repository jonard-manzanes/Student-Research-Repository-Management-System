import { Users } from 'lucide-react';
import { Link } from "react-router";
import { useCallback } from "react";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getAdminDashboard } from "../../services/adminDashboardService";
import { Button, ErrorState, LoadingState } from "../../components/ui";
import { AdminBadge, AdminPage } from "../../components/admin/AdminUI";
import { StudentSection } from "../../components/student/StudentUI";
import { HeadSummary } from "../../components/workspace/HeadUI";
import { HeadAnalyticsChart } from "../../components/workspace/HeadAnalyticsChart";
import { adminRoleLabels, formatAdminDateTime } from "../../utils/adminStats";
import { formatActivityAction, formatActivityDetails } from "../../utils/adminActivityLog";

export default function AdminDashboard({
  basePath = "/admin",
  title = "Administrator dashboard",
  description = "Repository-wide accounts, manuscripts, and operational health.",
}: {
  basePath?: string;
  title?: string;
  description?: string;
} = {}) {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAdminDashboard(token, signal), [token]);
  const { data, error, isLoading, refresh } = useStudentResource(load);
  if (isLoading || error || !data) return <AdminPage title={title} description={description}>
    {isLoading ? <LoadingState label="Loading administrator dashboard" /> : <>
      <ErrorState title="Could not load dashboard" description={error || "Dashboard information is unavailable."} />
      <Button onClick={refresh}>Try again</Button>
    </>}
  </AdminPage>;
  const { stats } = data;
  const approvedShare = stats.totalManuscripts ? Math.round(stats.approved / stats.totalManuscripts * 100) : 0;
  const pendingShare = stats.totalManuscripts ? stats.inWorkflow / stats.totalManuscripts * 100 : 0;

  return <AdminPage title={title} description={description}
    action={<>
      {basePath === "/admin" && <Link className="button button-primary button-md" to="/admin/users"><Users size={16} aria-hidden="true" />Manage Users</Link>}
    </>}>
    <HeadSummary items={[
      { label: "Total users", value: stats.totalUsers, helper: `${stats.activeUsers} active accounts` },
      { label: "Total manuscripts", value: stats.totalManuscripts, helper: `${stats.inWorkflow} in the approval workflow` },
      { label: "Approved manuscripts", value: stats.approved, helper: `${approvedShare}% of all manuscripts, including archived` },
      { label: "Pending administrative issues", value: stats.pendingIssues, helper: "Approved student manuscripts missing a current QR code", attention: stats.pendingIssues > 0 },
    ]} />

    <div className="admin-grid-3">
      <StudentSection title="Manuscripts by department">
        <HeadAnalyticsChart title="Manuscripts by department" rows={data.byDepartment} showScale={false} />
      </StudentSection>
      <StudentSection title="Approved vs. pending">
        <div className="admin-split" role="img" aria-label={`${stats.approved} approved, ${stats.inWorkflow} pending`}>
          <span style={{ width: approvedShare + "%" }} /><span style={{ width: pendingShare + "%" }} />
        </div>
        <ul className="admin-split-legend">
          <li><i aria-hidden="true" />Approved or archived · {stats.approved}</li>
          <li><i aria-hidden="true" />Pending in workflow · {stats.inWorkflow}</li>
        </ul>
      </StudentSection>
      <StudentSection title="Submissions by academic year">
        <HeadAnalyticsChart title="Submissions by academic year" rows={data.byYear} showScale={false} />
      </StudentSection>
    </div>

    <div className="admin-grid-2">
      <StudentSection className="admin-recent-activity" title="Recent system activity" action={basePath === "/admin" ? <Link className="student-text-link" to="/admin/activity-logs">View all logs</Link> : undefined}>
        {!data.logs.length && <p className="head-note">No system activity is recorded.</p>}
        <ul className="head-compact-list">
          {data.logs.slice(0, 5).map(log => <li key={log.id} className="head-activity-row">
            <h3 className="head-title-clamp">{formatActivityAction(log.action)}</h3>
            {formatActivityDetails(log.action, log.targetLabel) && <p className="head-title-clamp">{formatActivityDetails(log.action, log.targetLabel)}</p>}
            <span>{log.userName} · {adminRoleLabels[log.role]} · {formatAdminDateTime(log.timestamp)}</span>
          </li>)}
        </ul>
      </StudentSection>
      <StudentSection title="System alerts" action={<AdminBadge status={stats.pendingIssues ? "Warning" : "Success"} label={`${stats.pendingIssues} open`} />}>
        <p className="head-note">{stats.pendingIssues ? `${stats.pendingIssues} approved student manuscript(s) are missing a QR code for their current version.` : "No missing QR codes were found for approved student manuscripts."}</p>
        {stats.pendingIssues > 0 && basePath === "/admin" && <Link className="student-text-link" to="/admin/qr-verification">Review QR verification records</Link>}
      </StudentSection>
    </div>
  </AdminPage>;
}
