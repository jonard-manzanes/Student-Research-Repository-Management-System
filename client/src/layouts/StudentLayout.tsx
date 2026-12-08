import StudentSidebar from "../components/Sidebar/StudentSidebar";
import DashboardLayout from "./DashboardLayout";

import "./student-layout.css";
import "../pages/department_head/head-pages.css";
import "../components/admin/admin-pages.css";
import "../components/admin/admin-modal-layout.css";
import "../components/student/student-refinements.css";

export default function StudentLayout() {
  return <DashboardLayout className="student-workspace student-interface student-admin-interface admin-page" roleLabel="Student" sidebar={<StudentSidebar />} />;
}
