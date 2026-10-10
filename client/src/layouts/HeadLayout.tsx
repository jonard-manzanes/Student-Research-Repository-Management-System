import HeadSidebar from "../components/Sidebar/HeadSidebar";
import DashboardLayout from "./DashboardLayout";
import "./student-layout.css";

export default function HeadLayout() {
  return <DashboardLayout className="student-workspace" roleLabel="Department Head" sidebar={<HeadSidebar />} />;
}
