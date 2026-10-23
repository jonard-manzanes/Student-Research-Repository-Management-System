import AdviserSidebar from "../components/Sidebar/AdviserSidebar";
import DashboardLayout from "./DashboardLayout";
import "../components/workspace/staff-refinements.css";

export default function AdviserLayout() {
  return <DashboardLayout className="staff-interface adviser-interface" roleLabel="Adviser" sidebar={<AdviserSidebar />} />;
}
