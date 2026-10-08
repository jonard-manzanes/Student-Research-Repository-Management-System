import AdviserSidebar from "../components/Sidebar/AdviserSidebar";
import DashboardLayout from "./DashboardLayout";

export default function AdviserLayout() {
  return <DashboardLayout roleLabel="Adviser" sidebar={<AdviserSidebar />} />;
}
