import StudentSidebar from "../components/Sidebar/StudentSidebar";
import DashboardLayout from "./DashboardLayout";

export default function StudentLayout() {
  return <DashboardLayout roleLabel="Student" sidebar={<StudentSidebar />} />;
}
