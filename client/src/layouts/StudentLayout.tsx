import StudentSidebar from "../components/Sidebar/StudentSidebar";
import DashboardLayout from "./DashboardLayout";

import "./student-layout.css";

export default function StudentLayout() {
  return <DashboardLayout className="student-workspace" roleLabel="Student" sidebar={<StudentSidebar />} />;
}
