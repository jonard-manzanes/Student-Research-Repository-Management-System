import HeadSidebar from "../components/Sidebar/HeadSidebar";
import DashboardLayout from "./DashboardLayout";
import "./student-layout.css";
import "../components/workspace/staff-refinements.css";

export default function HeadLayout() {
  return <DashboardLayout className="student-workspace staff-interface head-interface" roleLabel="Department Head" sidebar={<HeadSidebar />} />;
}
