import AdminSidebar from "../components/Sidebar/AdminSidebar";
import WorkspaceLayout from "./WorkspaceLayout";

export default function AdminLayout() {
  return <WorkspaceLayout roleLabel="Administrator" sidebar={<AdminSidebar />} />;
}
