import '../components/admin/admin-pages.css';
import '../components/admin/admin-modal-layout.css';
import '../components/workspace/head-admin-pages.css';
import '../pages/adviser/adviser-pages.css';
import AdviserSidebar from "../components/Sidebar/AdviserSidebar";
import DashboardLayout from "./DashboardLayout";
import "../components/workspace/staff-refinements.css";

export default function AdviserLayout() {
  return <DashboardLayout className="staff-interface adviser-interface head-page admin-page head-admin-page" roleLabel="Adviser" sidebar={<AdviserSidebar />} />;
}
