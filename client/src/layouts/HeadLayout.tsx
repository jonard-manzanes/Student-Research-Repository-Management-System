import HeadSidebar from "../components/Sidebar/HeadSidebar";
import WorkspaceLayout from "./WorkspaceLayout";

export default function HeadLayout() {
  return <WorkspaceLayout roleLabel="Department Head" sidebar={<HeadSidebar />} />;
}
