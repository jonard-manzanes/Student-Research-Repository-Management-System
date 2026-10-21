import { useCallback } from "react";
import StaffProfile from "../../components/workspace/StaffProfile";
import { DepartmentHeadRows } from "../../components/ProfilePresence";
import { Button, ErrorState, LoadingState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getAdviserAssignments } from "../../services/adviserAssignmentService";

export default function AdviserProfile() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAdviserAssignments(token, signal), [token]);
  const { data, isLoading, error, refresh } = useStudentResource(load);
  return <StaffProfile role="Adviser" academicInformation={
    isLoading ? <LoadingState label="Loading academic information" />
      : error ? <><ErrorState title="Could not load academic information" description={error} /><Button onClick={refresh}>Try again</Button></>
      : <dl className="student-profile-details">
        <div><dt>Department</dt><dd>{data?.department_name || "Not available"}</dd></div>
        <DepartmentHeadRows heads={data?.department_heads} />
      </dl>
  } />;
}
