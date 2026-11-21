import { useCallback, useEffect } from "react";
import { AdminPage } from "../../components/admin/AdminUI";
import { Button, Card, ErrorState, LoadingState } from "../../components/ui";
import { ProfileAccountActions } from "../../components/ProfileAccountActions";
import { ProfilePhoto } from "../../components/ProfilePhoto";
import { StudentSection } from "../../components/student/StudentUI";
import { useAuth } from "../../hooks/useAuth";
import { useStudentResource } from "../../hooks/useStudentResource";
import { getAccountInfo } from "../../services/accountService";

export default function AdminProfile() {
  const { user: sessionUser, token, signIn } = useAuth();
  const load = useCallback((signal: AbortSignal) => getAccountInfo(token, signal), [token]);
  const { data: user, error, isLoading, refresh } = useStudentResource(load);

  useEffect(() => {
    if (user && token && (user.first_name !== sessionUser?.first_name || user.last_name !== sessionUser?.last_name || user.email !== sessionUser?.email)) {
      signIn(token, user);
    }
  }, [user, token, sessionUser, signIn]);

  const name = user ? [user.first_name, user.last_name].filter(Boolean).join(" ") || "Name unavailable" : "Name unavailable";
  const initials = user ? ((user.first_name?.[0] ?? "") + (user.last_name?.[0] ?? "")).toUpperCase() : "A";

  return <AdminPage title="Administrator profile" description="View and update your administrator account information.">
    {isLoading || !user ? isLoading ? <LoadingState label="Loading administrator profile" /> : <>
      <ErrorState title="Could not load administrator profile" description={error || "Account information is unavailable."} />
      <Button onClick={refresh}>Try again</Button>
    </> : <div className="grid gap-3 lg:grid-cols-[0.8fr_1.2fr]">
      <Card className="role-card">
        <div className="student-profile-summary-row">
          <ProfilePhoto initials={initials} name={name}>
            <h2 className="text-xl font-semibold text-slate-900">{name}</h2>
            <p className="text-sm text-slate-600">{user.email}</p>
            <p className="text-sm text-slate-600">System administrator</p>
          </ProfilePhoto>
          <ProfileAccountActions only="password" />
        </div>
      </Card>

      <StudentSection title="Account information" description="Details for your signed-in administrator account." action={<ProfileAccountActions only="edit" />}>
        <dl className="student-profile-details">
          <div><dt>Full name</dt><dd>{name}</dd></div>
          <div><dt>Email</dt><dd>{user.email}</dd></div>
          <div><dt>Account role</dt><dd>Administrator</dd></div>
          <div><dt>Account status</dt><dd>{user.is_active ? "Active" : "Inactive"}</dd></div>
        </dl>
      </StudentSection>
    </div>}
  </AdminPage>;
}
