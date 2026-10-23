import StudentSidebar from "../components/Sidebar/StudentSidebar";
import DashboardLayout from "./DashboardLayout";

import "./student-layout.css";
import "../components/student/student-refinements.css";

export default function StudentLayout() {
  return <DashboardLayout className="student-workspace student-interface" roleLabel="Student" sidebar={<StudentSidebar />} />;
}
