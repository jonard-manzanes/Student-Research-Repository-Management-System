import { WorkspacePage } from "../../components/workspace/WorkspaceUI";
export default function AdviserProfile() {
  return (
    <WorkspacePage title="Adviser profile" description="View your adviser identity, assignments, and review workload.">

      <div className="grid gap-3.5 lg:grid-cols-[0.8fr_1.2fr]">
        <section className="surface-card role-card">
          <div className="flex items-center gap-4">
            <div className="role-profile-initials">LS</div>
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Prof. Lina Santos</h2>
              <p className="text-sm text-slate-600">Computer Science Advisor</p>
            </div>
          </div>
        </section>

        <section className="surface-card role-card">
          <h2 className="text-lg font-semibold text-slate-900">Assigned workload</h2>
          <dl className="mt-4 grid gap-3.5 text-sm text-slate-600 sm:grid-cols-2">
            <div><dt className="font-medium text-slate-800">Advisees</dt><dd>18 students</dd></div>
            <div><dt className="font-medium text-slate-800">Pending reviews</dt><dd>5 manuscripts</dd></div>
            <div><dt className="font-medium text-slate-800">Approved</dt><dd>22 manuscripts</dd></div>
            <div><dt className="font-medium text-slate-800">Revision requests</dt><dd>3 active</dd></div>
          </dl>
        </section>
      </div>
    </WorkspacePage>
  );
}
