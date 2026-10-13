import { Link } from "react-router";
import { AlertTriangle, XCircle } from "lucide-react";
import { AdminBadge, AdminPage } from "../../components/admin/AdminUI";
import { StudentSection } from "../../components/student/StudentUI";
import { HeadSummary } from "../../components/workspace/HeadUI";
import { HeadAnalyticsChart } from "../../components/workspace/HeadAnalyticsChart";
import { useAdminData } from "../../hooks/useAdminData";
import { adminRoleLabels, buildAdminAlerts, dashboardStats, formatAdminDateTime, manuscriptsByDepartment, submissionsByYear } from "../../utils/adminStats";

const alertLinks = { integrity: "/admin/digital-preservation", archival: "/admin/digital-preservation", backup: "/admin/digital-preservation", qr: "/admin/qr-verification" };

export default function AdminDashboard() {
  const data = useAdminData();
  const stats = dashboardStats(data);
  const alerts = buildAdminAlerts(data);
  const approvedShare = stats.totalManuscripts ? Math.round(stats.approved / stats.totalManuscripts * 100) : 0;

  return <AdminPage title="Administrator dashboard" description="Repository-wide accounts, manuscripts, and operational health."
    action={<>
      <Link className="button button-secondary button-md" to="/admin/settings">Review settings</Link>
      <Link className="button button-primary button-md" to="/admin/users">Manage users</Link>
    </>}>
    <HeadSummary items={[
      { label: "Total users", value: stats.totalUsers, helper: `${stats.activeUsers} active accounts` },
      { label: "Total manuscripts", value: stats.totalManuscripts, helper: `${stats.inWorkflow} in the approval workflow` },
      { label: "Approved manuscripts", value: stats.approved, helper: `${approvedShare}% of all manuscripts, including archived` },
      { label: "Pending administrative issues", value: stats.pendingIssues, helper: "Integrity, archival, QR, and backup alerts" },
    ]} />

    <div className="admin-grid-3">
      <StudentSection title="Manuscripts by department">
        <HeadAnalyticsChart title="Manuscripts by department" rows={manuscriptsByDepartment(data)} showScale={false} />
      </StudentSection>
      <StudentSection title="Approved vs. pending">
        <div className="admin-split" role="img" aria-label={`${stats.approved} approved, ${stats.inWorkflow} pending`}>
          <span style={{ width: approvedShare + "%" }} /><span style={{ width: 100 - approvedShare + "%" }} />
        </div>
        <ul className="admin-split-legend">
          <li><i aria-hidden="true" />Approved or archived · {stats.approved}</li>
          <li><i aria-hidden="true" />Pending in workflow · {stats.inWorkflow}</li>
        </ul>
      </StudentSection>
      <StudentSection title="Submissions by academic year">
        <HeadAnalyticsChart title="Submissions by academic year" rows={submissionsByYear(data)} showScale={false} />
      </StudentSection>
    </div>

    <div className="admin-grid-2">
      <StudentSection title="Recent system activity" action={<Link className="student-text-link" to="/admin/activity-logs">View all logs</Link>}>
        <ul className="head-compact-list">
          {data.logs.slice(0, 7).map(log => <li key={log.id} className="head-activity-row">
            <h3 className="head-title-clamp">{log.action}</h3>
            <p className="head-title-clamp">{log.targetLabel}</p>
            <span>{log.userName} · {adminRoleLabels[log.role]} · {formatAdminDateTime(log.timestamp)}</span>
          </li>)}
        </ul>
      </StudentSection>
      <StudentSection title="System alerts" action={<AdminBadge status={alerts.length ? "Warning" : "Success"} label={`${alerts.length} open`} />}>
        {alerts.length ? <ul className="head-compact-list">
          {alerts.slice(0, 7).map(alert => <li key={alert.id} className={"admin-alert" + (alert.severity === "error" ? " admin-alert-error" : "")}>
            {alert.severity === "error" ? <XCircle size={16} aria-hidden="true" /> : <AlertTriangle size={16} aria-hidden="true" />}
            <strong><Link to={alertLinks[alert.kind]}>{alert.title}</Link></strong>
            <p className="head-title-clamp">{alert.detail}</p>
            <p>{formatAdminDateTime(alert.date)}</p>
          </li>)}
        </ul> : <p className="head-note">No open alerts.</p>}
        {alerts.length > 7 && <p className="head-note">{alerts.length - 7} more alerts on the Digital Preservation and QR Verification pages.</p>}
      </StudentSection>
    </div>
  </AdminPage>;
}
