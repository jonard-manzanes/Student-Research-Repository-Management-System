import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
import { Card, ErrorState } from "../../components/ui";

export default function AdviserRepository() {
  return (
    <WorkspacePage title="Research Repository" description="Discover published research across disciplines.">
      <Card>
        <ErrorState title="Published research unavailable" description="Repository publication is not configured yet. Published research will appear here once it becomes available." />
      </Card>
    </WorkspacePage>
  );
}
