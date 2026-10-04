import AdviserSidebar from "../components/Sidebar/AdviserSidebar";
import WorkspaceLayout from "./WorkspaceLayout";

export default function AdviserLayout() {
  return <WorkspaceLayout roleLabel="Adviser" sidebar={<AdviserSidebar />} />;
}
