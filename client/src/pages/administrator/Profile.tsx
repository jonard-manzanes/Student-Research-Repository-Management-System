import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
export default function AdminProfile() {
  return (
    <WorkspacePage title="Administrator profile" description="View your administrator identity and system access overview.">

      <div className="grid gap-3.5 lg:grid-cols-[0.8fr_1.2fr]">
        <section className="surface-card role-card">
          <div className="flex items-center gap-4">
            <div className="role-profile-initials">AM</div>
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Admin Maria</h2>
              <p className="text-sm text-slate-600">System administrator</p>
            </div>
          </div>
        </section>

        <section className="surface-card role-card">
          <h2 className="text-lg font-semibold text-slate-900">Role access</h2>
          <dl className="mt-4 grid gap-3.5 text-sm text-slate-600 sm:grid-cols-2">
            <div><dt className="font-medium text-slate-800">Roles</dt><dd>Administrator</dd></div>
            <div><dt className="font-medium text-slate-800">Permissions</dt><dd>Full system access</dd></div>
            <div><dt className="font-medium text-slate-800">Last backup</dt><dd>Today, 02:00 AM</dd></div>
            <div><dt className="font-medium text-slate-800">Security status</dt><dd>Protected</dd></div>
          </dl>
        </section>
      </div>
    </WorkspacePage>
  );
}
