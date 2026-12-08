import { UserPlus } from 'lucide-react';
import { useCallback, useState } from "react";
import { Button, Card, ErrorState, LoadingState, Modal } from "../../components/ui";
import { DepartmentHeadRows, PresenceValue } from "../../components/ProfilePresence";
import { AdviserJoinForm } from "../../components/student/StudentAdviser";
import { useAdviserAssignment } from "../../hooks/useAdviserAssignment";
import { ProfileAccountActions } from "../../components/ProfileAccountActions";
import { StudentPage, StudentSection } from "../../components/student/StudentUI";
import { useAuth } from "../../hooks/useAuth";
import { ProfilePhoto } from "../../components/ProfilePhoto";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getManuscriptSubmissionOptions } from "../../services/manuscriptService";
import { ADVISER_ASSIGNMENTS_CHANGED_EVENT } from "../../services/adviserAssignmentService";
import type { SubmissionOptions } from "../../types/manuscript";
import "./profile.css";

// Academic details rarely change, so repeat visits and tab switches reuse them for a few minutes
// instead of refetching; an adviser assignment change in this browser clears them immediately.
const ACADEMIC_CACHE_MS = 5 * 60 * 1000;
let academicCache: { token: string; loadedAt: number; data: SubmissionOptions } | null = null;
if (typeof window !== "undefined") window.addEventListener(ADVISER_ASSIGNMENTS_CHANGED_EVENT, () => { academicCache = null; });
async function loadAcademicInformation(token: string, signal: AbortSignal) {
  if (academicCache?.token === token && Date.now() - academicCache.loadedAt < ACADEMIC_CACHE_MS) return academicCache.data;
  const data = await getManuscriptSubmissionOptions(token, signal);
  academicCache = { token, loadedAt: Date.now(), data };
  return data;
}

export default function StudentProfile() {
  const { user, token } = useAuth();
  const load = useCallback((signal: AbortSignal) => {
    if (!token) throw new Error("Your session is no longer active. Please sign in again.");
    return loadAcademicInformation(token, signal);
  }, [token]);
  const { data, isLoading, error, refresh } = useStudentResource(load);
  const academicData = data?.student.id === user?.id ? data : null;
  // Refreshed every 30 seconds so adviser and department head status stay current.
  const live = useAdviserAssignment();
  const assignment = live.data ?? academicData?.adviserAssignment;
  const [joinOpen, setJoinOpen] = useState(false);
  const program = academicData?.programs.find(item => item.id === academicData.student.program_id);
  const department = academicData?.departments.find(item => item.id === academicData.student.department_id);
  const name = user
    ? `${user.first_name} ${user.last_name}`.replace(/(^|[\s'-])(\p{L})/gu, (_, separator: string, letter: string) => separator + letter.toLocaleUpperCase())
    : "Name unavailable";
  const initials = user ? ((user.first_name?.[0] ?? "") + (user.last_name?.[0] ?? "")).toUpperCase() : "";
  return (
    <StudentPage title="My Profile" description="Review your account and academic information.">
      <div className="student-profile-overview">
        <Card className="student-section">
          <div className="student-profile-summary-row">
          <ProfilePhoto initials={initials} name={name}>
            <h2>{name}</h2><p>{user?.email || "Email unavailable"}</p>
          </ProfilePhoto>
          <ProfileAccountActions only="password" />
          </div>
        </Card>
        <StudentSection title="Account information" description="Your signed-in student account.">
          <dl className="student-profile-details">
            <div><dt>Full name</dt><dd>{name}</dd></div>
            <div><dt>Email</dt><dd>{user?.email || "Not available"}</dd></div>
            <div><dt>Account role</dt><dd>Student</dd></div>
            <div><dt>Student ID</dt><dd>{user?.student_number || "Not provided"}</dd></div>
          </dl>
        </StudentSection>
        <StudentSection title="Academic information" description="Your department, program and adviser assignment details.">
          {isLoading ? <LoadingState label="Loading academic information" /> : error ? <><ErrorState title="Could not load academic information" description={error} /><Button onClick={refresh}>Try again</Button></> : (
            <dl className="student-profile-details">
              <div><dt>Program</dt><dd>{program?.name || "Not available"}</dd></div>
              <div><dt>Department</dt><dd>{department?.name || "Not available"}</dd></div>
              <div><dt>Research Adviser</dt>{assignment?.status === "assigned" && assignment.assignment
                ? <PresenceValue name={assignment.assignment.adviser_name} online={assignment.assignment.adviser_online} />
                : <dd>{assignment?.status === "pending" ? (assignment.request?.adviser_name ? assignment.request.adviser_name + " (Pending Approval)" : "Pending Approval") : "Not Assigned"}
                  {(assignment?.status === "unassigned" || assignment?.status === "rejected") && <span className="profile-join-adviser">
                    {assignment.status === "rejected" && <p className="submit-field-hint">Your previous request was rejected. You may request another adviser.</p>}
                    <Button type="button" variant="quiet" size="sm" disabled={!token} onClick={() => setJoinOpen(true)}><UserPlus size={16} aria-hidden="true" />Join Adviser</Button>
                  </span>}</dd>}</div>
              {assignment?.status === "assigned"
                ? <DepartmentHeadRows heads={assignment.department_heads} />
                : <div><dt>Adviser Assignment Status</dt><dd>{assignment?.status === "pending" ? "Pending Approval" : "Not Assigned"}</dd></div>}
            </dl>
          )}
          <Modal closeIcon className="admin-modal" title="Join Adviser" open={joinOpen} onClose={() => setJoinOpen(false)}>
            <AdviserJoinForm onJoined={() => { academicCache = null; live.refresh(); setJoinOpen(false); }} />
          </Modal>
        </StudentSection>
      </div>
    </StudentPage>
  );
}
