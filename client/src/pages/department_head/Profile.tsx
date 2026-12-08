import "./head-pages.css";
import '../../components/admin/admin-pages.css';
import '../../components/admin/admin-modal-layout.css';
import '../../components/workspace/head-admin-pages.css';
import { useCallback } from "react";
import StaffProfile from "../../components/workspace/StaffProfile";
import { Button, ErrorState, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useHeadResource } from "../../hooks/useHeadResource";
import { getHeadProfile } from "../../services/headWorkspaceService";
import type { HeadProfileData, HeadResource } from "../../types/headWorkspace";

export default function HeadProfile({ resource: supplied }: { resource?: HeadResource<HeadProfileData> }) {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getHeadProfile(token, signal), [token]);
  const resource = useHeadResource(load, supplied);
  return <div className="head-page admin-page head-admin-page"><StaffProfile role="Department Head" academicInformation={
    resource.isLoading ? <LoadingState label="Loading department information" /> : resource.error ? <>
      <ErrorState title="Could not load department information" description={resource.error} />
      {resource.onRetry && <Button onClick={resource.onRetry}>Try again</Button>}
    </> : <dl className="student-profile-details"><div><dt>Department</dt><dd>{resource.data?.department_name ?? "Not available"}</dd></div></dl>
  } /></div>;
}
