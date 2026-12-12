import LibraryStaffSidebar from "../components/Sidebar/LibraryStaffSidebar";
import DashboardLayout from "./DashboardLayout";
import "../components/workspace/staff-refinements.css";

export default function LibraryStaffLayout() {
  return <DashboardLayout roleLabel="Library Staff" sidebar={<LibraryStaffSidebar />} className="admin-workspace staff-interface admin-interface" />;
}
