import AdminSidebar from "../components/Sidebar/AdminSidebar";
import DashboardLayout from "./DashboardLayout";
import "../components/workspace/staff-refinements.css";

export default function AdminLayout() {
  return <DashboardLayout roleLabel="Administrator" sidebar={<AdminSidebar />} className="admin-workspace staff-interface admin-interface" />;
}
