import AdminSidebar from "../components/Sidebar/AdminSidebar";
import DashboardLayout from "./DashboardLayout";

export default function AdminLayout() {
  return <DashboardLayout roleLabel="Administrator" sidebar={<AdminSidebar />} className="admin-workspace" />;
}
