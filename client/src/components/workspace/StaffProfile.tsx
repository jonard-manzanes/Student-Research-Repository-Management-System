import type { ReactNode } from "react";
import { Card } from "../ui";
import { StudentPage, StudentSection } from "../student/StudentUI";
import { useAuth } from "../../hooks/useAuth";
import { ProfilePhoto } from "../ProfilePhoto";
import { ProfileAccountActions } from "../ProfileAccountActions";
import "../../pages/student/profile.css";

export default function StaffProfile({ role, academicInformation }: { role: "Adviser" | "Department Head"; academicInformation?: ReactNode }) {
  const { user } = useAuth();
  const name = user ? [user.first_name, user.last_name].filter(Boolean).join(" ") || "Name unavailable" : "Name unavailable";
  const initials = user ? ((user.first_name?.[0] ?? "") + (user.last_name?.[0] ?? "")).toUpperCase() : "";

  return (
    <StudentPage title="My Profile" description="Review your account and university-managed academic information.">
      <div className="student-profile-overview">
        <Card className="student-section">
          <div className="student-profile-summary-row">
            <ProfilePhoto initials={initials} name={name}>
              <h2>{name}</h2><p>{user?.email || "Email unavailable"}</p>
            </ProfilePhoto>
            <ProfileAccountActions only="password" />
          </div>
        </Card>
        <StudentSection title="Account information" description={"Your signed-in " + role.toLowerCase() + " account."} action={<ProfileAccountActions only="edit" />}>
          <dl className="student-profile-details">
            <div><dt>Full name</dt><dd>{name}</dd></div>
            <div><dt>Email</dt><dd>{user?.email || "Not available"}</dd></div>
            <div><dt>Account role</dt><dd>{role}</dd></div>
          </dl>
        </StudentSection>
        <StudentSection title="Academic information" description="University-managed fields are read-only. Contact your department if these details need correction.">
          {academicInformation ?? <dl className="student-profile-details">
            <div><dt>Department</dt><dd>Not available in your profile</dd></div>
          </dl>}
        </StudentSection>
      </div>
    </StudentPage>
  );
}
