import HeadSidebar from "../components/Sidebar/HeadSidebar";
import DashboardLayout from "./DashboardLayout";

export default function HeadLayout() {
  return <DashboardLayout roleLabel="Department Head" sidebar={<HeadSidebar />} />;
}
