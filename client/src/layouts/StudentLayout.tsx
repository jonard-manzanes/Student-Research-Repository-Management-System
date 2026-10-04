import StudentSidebar from "../components/Sidebar/StudentSidebar";
import WorkspaceLayout from "./WorkspaceLayout";

export default function StudentLayout() {
  return <WorkspaceLayout roleLabel="Student" sidebar={<StudentSidebar />} />;
}
